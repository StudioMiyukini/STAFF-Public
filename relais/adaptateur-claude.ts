/*
 * @id     staff.relais.claude
 * @do     piloter_claude_code
 * @role   adaptateur
 * @layer  relais
 * @human  Staff : pilote `claude -p` en stream-json (tours injectés, événements normalisés, usage, interruption), hooks de permission et d'oreilles.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import readline from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import type { Adaptateur, ConfigSession, Emettre, ImageTour } from './types';
import { ENV_INTERNES, nomEnvPermis } from '../shared/env-noms';

const CLAUDE = process.env.STAFF_CLAUDE_BIN || path.join(process.env.HOME || '', '.local/bin/claude');
const ICI = path.dirname(new URL(import.meta.url).pathname);

function fusion(a: any, b: any): any {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return b ?? a;
  const out = { ...(a || {}) };
  for (const [k, v] of Object.entries(b)) out[k] = (v && typeof v === 'object' && !Array.isArray(v)) ? fusion(out[k], v) : v;
  return out;
}

function resumeEntree(nom: string, e: any): string {
  const v = e?.command ?? e?.file_path ?? e?.pattern ?? e?.url ?? e?.description ?? e?.prompt ?? '';
  const s = String(typeof v === 'string' ? v : JSON.stringify(v)).replace(/\s+/g, ' ');
  return s.length > 200 ? s.slice(0, 199) + '…' : s;
}

/** PATH minimal des sessions (jamais celui du relais, qui peut contenir des chemins d'outils internes). */
const PATH_SYSTEME = '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';
/** PATH d'une session : `eq`, puis les répertoires système, puis ~/.local/bin (outils de l'utilisateur, jamais prioritaires). Pur. */
export function cheminSession(eq: string, binLocal: string): string {
  return `${eq}:${PATH_SYSTEME}:${binLocal}`;
}
/** Variables du système transmises aux sessions (liste blanche). Tout le reste du relais est écarté : SSH_AUTH_SOCK, CLAUDE_CODE_*, PM2_*… */
const ENV_SYSTEME = ['HOME', 'USER', 'LOGNAME', 'LANG', 'LANGUAGE', 'LC_ALL', 'LC_CTYPE', 'TERM', 'TZ', 'TMPDIR', 'SHELL'];

/** Environnement d'une session Claude : liste blanche du système + variables de la session (EQ_*, env et secrets_env du profil). */
export function environnementSession(envSession: Record<string, string>, chemin: string, source: NodeJS.ProcessEnv = process.env): Record<string, string> {
  const env: Record<string, string> = {};
  for (const k of ENV_SYSTEME) if (source[k]) env[k] = source[k]!;
  // Liste blanche : variables internes posées par Staff, ou noms applicatifs (règle partagée avec le hub).
  for (const [k, v] of Object.entries(envSession)) if (ENV_INTERNES.has(k) || nomEnvPermis(k)) env[k] = v;
  env.PATH = chemin;
  // Pas de CLAUDE.md hérités (ex. /opt/staff/CLAUDE.md) : le cadre de l'agent arrive par sa mission (contexte léger).
  env.CLAUDE_CODE_DISABLE_CLAUDE_MDS = '1';
  return env;
}

export class AdaptateurClaude implements Adaptateur {
  occupe = false;
  private proc?: ChildProcess;
  private file: Array<{ texte: string; messages: number[]; images?: ImageTour[] }> = [];
  private coutCumul = 0;
  private dernierContexte = 0;
  private stderr = '';
  private arretDemande = false;
  private rcRequete: string | null = null;

  constructor(private cfg: ConfigSession, private emettre: Emettre, private home: string) {}

  demarrer(): void {
    const dir = path.join(this.home, 'sessions', String(this.cfg.id));
    fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
    const hookPerm = path.join(ICI, 'hook-permission.mjs');
    const hookOreilles = path.join(ICI, 'hook-oreilles.mjs');
    const reglages = fusion({
      autoMemoryEnabled: false,
      // Messagerie inter-sessions de Claude Code (SendMessage / ListAgents, sockets cc-socks) : jamais pour une session Staff,
      // qui ne parle qu'à son équipe par Staff. Réception d'autres sessions retenue (« hold »).
      crossSessionInbound: 'hold',
      permissions: { allow: ['Bash(eq *)'], deny: ['SendMessage', 'ListAgents'] },
      hooks: {
        // Node en CHEMIN ABSOLU (celui du relais), jamais `node` résolu par le PATH de la session (binaire substituable).
        PreToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: `${JSON.stringify(process.execPath)} ${JSON.stringify(hookPerm)}`, timeout: 900 }] }],
        PostToolUse: [{ matcher: '*', hooks: [{ type: 'command', command: `${JSON.stringify(process.execPath)} ${JSON.stringify(hookOreilles)}`, timeout: 10 }] }],
      },
    }, this.cfg.reglages || {});
    const fichier = path.join(dir, 'settings.json');
    fs.writeFileSync(fichier, JSON.stringify(reglages, null, 2), { mode: 0o600 });

    const args = ['-p', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose',
      '--strict-mcp-config', '--setting-sources', '', '--settings', fichier, '--permission-prompts', 'none',
      '--name', this.cfg.nom, '--append-system-prompt', this.cfg.consigne, ...this.cfg.args];
    if (this.cfg.reprise) args.push('--resume', this.cfg.reprise);
    const binLocal = path.join(process.env.HOME || '', '.local/bin');
    // Sous-agents figés sur le modèle de la session (jamais un autre, ex. fable).
    const iModele = this.cfg.args.indexOf('--model');
    if (iModele >= 0 && this.cfg.args[iModele + 1]) this.cfg.env = { ...this.cfg.env, CLAUDE_CODE_SUBAGENT_MODEL: this.cfg.args[iModele + 1] };
    // ~/.local/bin APRÈS les répertoires système : un fichier qui y est déposé ne masque jamais un binaire du système.
    const env = environnementSession(this.cfg.env, cheminSession(path.resolve(ICI, '../eq'), binLocal));
    this.proc = spawn(CLAUDE, args, { cwd: this.cfg.dossier, env, stdio: ['pipe', 'pipe', 'pipe'] });
    this.proc.stderr!.on('data', (d) => { this.stderr = (this.stderr + d.toString()).slice(-4000); });
    this.proc.stdin!.on('error', () => undefined);
    readline.createInterface({ input: this.proc.stdout! }).on('line', (l) => this.lire(l));
    let fini = false;
    const finir = (code: number) => {
      if (fini) return;
      fini = true;
      this.occupe = false;
      this.emettre({ type: 'fin', code, stderr: this.stderr.slice(-800) });
    };
    this.proc.on('exit', (code) => finir(this.arretDemande ? 0 : (code ?? -1)));
    // Échec du lancement (dossier ou binaire absent) : `error` sans `exit` → fin en erreur, jamais de plantage du relais.
    this.proc.on('error', (e) => { this.emettre({ type: 'erreur', message: `lancement claude : ${e.message}` }); finir(-1); });
    this.emettre({ type: 'lance' }); // claude -p n'émet « init » qu'au premier tour
    // Remote Control (pour l’opérateur : claude.ai/code, appli mobile). `--remote-control` est ignoré en mode -p ;
    // la requête de contrôle stream-json `remote_control` l'active (essai du 29/11, claude 2.1.322). Au repos, aucun token.
    if (this.cfg.remote_control) {
      this.rcRequete = crypto.randomUUID();
      this.proc.stdin!.write(JSON.stringify({ type: 'control_request', request_id: this.rcRequete, request: { subtype: 'remote_control', enabled: true, name: this.cfg.remote_control } }) + '\n');
    }
    if (this.cfg.premier) this.envoyer(this.cfg.premier, []);
  }

  private lire(ligne: string): void {
    let e: any;
    try { e = JSON.parse(ligne); } catch { return; }
    switch (e.type) {
      case 'system':
        if (e.subtype === 'init') this.emettre({ type: 'init', cli_session_id: e.session_id, modele: e.model });
        else if (e.subtype === 'bridge_state') this.emettre({ type: 'rc', etat: e.state });
        break;
      case 'control_response':
        if (this.rcRequete && e.response?.request_id === this.rcRequete) {
          const r = e.response;
          this.emettre({ type: 'rc', etat: r.subtype === 'success' ? 'active' : 'erreur', url: r.response?.session_url, erreur: r.error });
        }
        break;
      case 'assistant': {
        if (!this.occupe) { this.occupe = true; this.emettre({ type: 'tour_debut', distant: true }); } // tour lancé par Remote Control
        const u = e.message?.usage;
        if (u) {
          const ctx = (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
          if (ctx && Math.abs(ctx - this.dernierContexte) > 500) { this.dernierContexte = ctx; this.emettre({ type: 'contexte', tokens: ctx }); }
        }
        if (e.parent_tool_use_id) break; // sous-agent : on ne relaie que la session principale
        for (const c of e.message?.content || []) {
          if (c.type === 'text' && c.text?.trim()) this.emettre({ type: 'texte', texte: c.text });
          else if (c.type === 'tool_use') this.emettre({ type: 'outil', nom: c.name, resume: resumeEntree(c.name, c.input) });
        }
        break;
      }
      case 'user':
        for (const c of e.message?.content || []) {
          if (c?.type === 'tool_result' && c.is_error) {
            const t = Array.isArray(c.content) ? c.content.map((x: any) => x.text || '').join(' ') : String(c.content || '');
            this.emettre({ type: 'resultat_outil', erreur: true, extrait: t.slice(0, 600) });
          }
        }
        break;
      case 'rate_limit_event':
        // `brut` : fenêtres de quota (unifiedWindows five_hour / seven_day, utilization 0–1), lues par le hub (quota.ts).
        this.emettre({ type: 'limite', statut: e.rate_limit_info?.status, reinit: e.rate_limit_info?.resetsAt, genre: e.rate_limit_info?.rateLimitType, brut: e.rate_limit_info });
        break;
      case 'result': {
        const cumul = Number(e.total_cost_usd) || 0;
        const delta = Math.max(0, cumul - this.coutCumul);
        this.coutCumul = cumul;
        this.emettre({ type: 'usage', usage: e.usage || {}, cout_usd: delta });
        // `enchaine` : des tours attendent dans la file ; le prochain part aussitôt (le hub diffère alors un arrêt budget ou une rotation).
        this.emettre({ type: 'tour_fin', erreur: !!e.is_error, sous_type: e.subtype, duree_ms: e.duration_ms, resultat: typeof e.result === 'string' ? e.result.slice(0, 500) : '', enchaine: this.file.length > 0 });
        this.occupe = false;
        this.vider();
        break;
      }
    }
  }

  envoyer(texte: string, messages: number[], images: ImageTour[] = []): void {
    this.file.push({ texte, messages, images });
    if (!this.occupe) this.vider();
  }

  /** Écrit la file en UN seul tour (regroupement des oreilles), puis accuse la livraison. */
  private vider(): void {
    if (this.occupe || !this.file.length || !this.proc?.stdin?.writable) return;
    const lot = this.file.splice(0);
    const texte = lot.map((x) => x.texte).join('\n\n');
    this.occupe = true;
    this.emettre({ type: 'tour_debut' });
    // Images : blocs de contenu `image` (base64) avant le texte, pour que le modèle les VOIE.
    const images = lot.flatMap((x) => x.images ?? []);
    const content = images.length
      ? [...images.map((i) => ({ type: 'image', source: { type: 'base64', media_type: i.media_type, data: i.data } })), { type: 'text', text: texte }]
      : texte;
    this.proc.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content } }) + '\n');
    const ids = lot.flatMap((x) => x.messages);
    if (ids.length) this.emettre({ type: '__livre', messages: ids });
  }

  interrompre(): void {
    if (!this.proc?.stdin?.writable) return;
    this.proc.stdin.write(JSON.stringify({ type: 'control_request', request_id: crypto.randomUUID(), request: { subtype: 'interrupt' } }) + '\n');
  }

  arreter(): void {
    this.arretDemande = true;
    const p = this.proc;
    if (!p || p.exitCode !== null) return;
    p.stdin?.end();
    setTimeout(() => { if (p.exitCode === null) p.kill('SIGTERM'); }, 3000).unref();
    setTimeout(() => { if (p.exitCode === null) p.kill('SIGKILL'); }, 10000).unref();
  }
}
