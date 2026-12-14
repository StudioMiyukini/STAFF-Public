/*
 * @id     staff.relais.grok
 * @do     piloter_grok_cli
 * @role   adaptateur
 * @layer  relais
 * @human  Staff : pilote le CLI `grok` (xAI, abonnement X Premium) en mode sans interaction — un processus par tour, session reprise par son UUID, sortie streaming-json.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import readline from 'node:readline';
import path from 'node:path';
import fs from 'node:fs';
import type { Adaptateur, ConfigSession, Emettre, ImageTour } from './types';
import { variablesSessionCodex } from './adaptateur-codex';

const ICI = path.dirname(new URL(import.meta.url).pathname);

/** Binaire grok : STAFF_GROK_BIN, sinon le PATH du relais, sinon ~/.local/bin/grok (installation npm utilisateur). */
export function binaireGrok(env: NodeJS.ProcessEnv = process.env): string {
  if (env.STAFF_GROK_BIN) return env.STAFF_GROK_BIN;
  for (const d of (env.PATH || '').split(':')) {
    const f = path.join(d, 'grok');
    if (d && fs.existsSync(f)) return f;
  }
  return path.join(env.HOME || '', '.local/bin/grok');
}

/** Consigne maximale passée par --rules (argument de ligne de commande : limite noyau de 128 Kio par argument). */
export const RULES_MAX = 100_000;

/**
 * Variables de session transmises à grok : même filtre que Codex (EQ_* et noms applicatifs permis), moins les variables
 * qui feraient basculer le CLI sur l'API payante ou changeraient sa configuration (XAI_*, GROK_*). Pur.
 */
export function variablesSessionGrok(envSession: Record<string, string>): Record<string, string> {
  const out = variablesSessionCodex(envSession);
  for (const k of Object.keys(out)) if (/^(XAI_|GROK_)/.test(k)) delete out[k];
  return out;
}

/** Environnement du processus grok : liste blanche du noyau + variables de session + PATH (eq d'abord, ~/.local/bin en dernier). Pur. */
export function environnementGrok(cfg: ConfigSession, source: NodeJS.ProcessEnv, eqDir: string): Record<string, string> {
  const base: Record<string, string> = {};
  for (const k of ['HOME', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'TERM', 'TMPDIR', 'SHELL', 'TZ']) if (source[k]) base[k] = source[k]!;
  const binLocal = path.join(source.HOME || '', '.local/bin');
  const g = cfg.grok || {};
  return {
    ...base,
    ...variablesSessionGrok(cfg.env),
    // Serveurs MCP de Claude Code / Cursor : pas chargés par défaut (contexte de départ léger, pas d'outils hors rôle).
    GROK_CLAUDE_MCPS_ENABLED: g.mcp ? '1' : '0',
    GROK_CURSOR_MCPS_ENABLED: g.mcp ? '1' : '0',
    PATH: `${eqDir}:${(source.PATH || '').split(':').filter((d) => d && !d.includes('.local/bin')).join(':')}:${binLocal}`,
  };
}

/**
 * Arguments d'un tour (le texte du tour passe par l'entrée standard, jamais en argument). Pur.
 * Premier tour : `-s <uuid>` crée la session ; tours suivants et reprise : `-r <uuid>`.
 */
/** Profil de bac à sable par défaut (défini dans ~/.grok/sandbox.toml, deny = secrets du socle). */
export const PROFIL_SANDBOX_DEFAUT = 'staff';
/** Profils sans confinement (ou trop larges) refusés pour une session Staff. */
export const SANDBOX_REFUSES = new Set(['off', 'disabled', 'none', 'devbox']);

export function argumentsGrok(cfg: ConfigSession, sessionId: string, sessionExiste: boolean): string[] {
  const g = cfg.grok || {};
  const a = ['--no-auto-update', '-p', '--output-format', 'streaming-json',
    // Politique « full auto sauf refus explicites » : tout est approuvé, les interdits du profil passent en --deny.
    '--permission-mode', g.permission && g.permission !== 'plan' ? g.permission : 'bypassPermissions'];
  a.push(sessionExiste ? '-r' : '-s', sessionId);
  if (g.model) a.push('-m', g.model);
  if (g.effort) a.push('--effort', g.effort);
  // Bac à sable OBLIGATOIRE : les sessions Grok ne passent pas par /v1/permissions du hub, donc le noyau
  // (Landlock, profil « staff » de ~/.grok/sandbox.toml) bloque les secrets du socle et confine l'écriture.
  // Aucun profil sans confinement n'est accepté.
  const sandbox = (g.sandbox || PROFIL_SANDBOX_DEFAUT).trim();
  if (SANDBOX_REFUSES.has(sandbox.toLowerCase())) throw new Error(`grok : bac à sable « ${sandbox} » refusé (confinement obligatoire)`);
  a.push('--sandbox', sandbox);
  if (g.max_turns && g.max_turns > 0) a.push('--max-turns', String(Math.floor(g.max_turns)));
  if (g.outils?.length) a.push('--tools', g.outils.join(','));
  for (const r of g.interdits ?? []) a.push('--deny', r);
  const consigne = (cfg.consigne || '').trim();
  if (consigne) {
    if (Buffer.byteLength(consigne) > RULES_MAX) throw new Error(`consigne trop longue pour grok --rules (${Buffer.byteLength(consigne)} octets > ${RULES_MAX})`);
    a.push('--rules', consigne);
  }
  return a;
}

/** Fin de tour réussie ? (`end_turn` ; toute raison inconnue compte comme un échec, selon la doc du CLI). Pur. */
export function tourReussi(stopReason: unknown): boolean {
  return stopReason === 'end_turn';
}

export class AdaptateurGrok implements Adaptateur {
  occupe = false;
  private proc?: ChildProcess;
  private sessionId = '';
  private sessionExiste = false;
  private file: Array<{ texte: string; messages: number[]; images?: ImageTour[] }> = [];
  private arretDemande = false;
  private interrompu = false;
  private fini = false;
  private stderr = '';
  private tampon = '';
  private finVue = false;
  private debutTour = 0;

  constructor(private cfg: ConfigSession, private emettre: Emettre) {}

  private finir(code: number): void {
    if (this.fini) return;
    this.fini = true;
    this.occupe = false;
    this.emettre({ type: 'fin', code, stderr: this.stderr.slice(-800) });
  }

  demarrer(): void {
    // Session grok : reprise par son UUID, ou UUID neuf créé au premier tour. Aucun processus entre deux tours.
    this.sessionId = this.cfg.reprise || randomUUID();
    this.sessionExiste = !!this.cfg.reprise;
    this.emettre({ type: 'init', cli_session_id: this.sessionId, modele: this.cfg.grok?.model });
    if (this.cfg.premier) this.file.push({ texte: this.cfg.premier, messages: [] });
    this.vider();
  }

  envoyer(texte: string, messages: number[], images: ImageTour[] = []): void {
    if (this.arretDemande) return;
    this.file.push({ texte, messages, images });
    this.vider();
  }

  private vider(): void {
    // `this.proc` : le processus du tour précédent peut encore se fermer après son `end` → jamais deux processus à la fois.
    if (this.fini || this.arretDemande || this.occupe || this.proc || !this.file.length) return;
    const lot = this.file.splice(0);
    const imgs = lot.flatMap((x) => x.images ?? []);
    // Images du tour : chemins absolus cités dans le texte (le CLI les lit avec son outil de lecture).
    const texte = lot.map((x) => x.texte).join('\n\n') + (imgs.length ? `\n\nImages jointes (chemins locaux) :\n${imgs.map((i) => `- ${i.chemin}`).join('\n')}` : '');
    let args: string[];
    try { args = argumentsGrok(this.cfg, this.sessionId, this.sessionExiste); } catch (e: any) {
      this.emettre({ type: 'erreur', message: `grok : ${e.message}` });
      this.emettre({ type: 'tour_fin', erreur: true, sous_type: 'arguments' });
      return;
    }
    this.occupe = true;
    this.interrompu = false;
    this.finVue = false;
    this.tampon = '';
    this.debutTour = Date.now();
    this.emettre({ type: 'tour_debut' });
    const p = spawn(binaireGrok(), args, { cwd: this.cfg.dossier, env: environnementGrok(this.cfg, process.env, path.resolve(ICI, '../eq')), stdio: ['pipe', 'pipe', 'pipe'] });
    this.proc = p;
    p.stderr!.on('data', (d) => { this.stderr = (this.stderr + d.toString()).slice(-4000); });
    p.stdin!.on('error', () => undefined);
    p.stdin!.end(texte);
    readline.createInterface({ input: p.stdout! }).on('line', (l) => this.lire(l));
    p.on('error', (e) => {
      this.emettre({ type: 'erreur', message: `lancement grok : ${e.message}` });
      this.terminerTour(-1);
    });
    p.on('exit', (code) => this.terminerTour(code ?? -1));
    const ids = lot.flatMap((x) => x.messages);
    if (ids.length) this.emettre({ type: '__livre', messages: ids });
  }

  private vidanger(): void {
    if (this.tampon.trim()) this.emettre({ type: 'texte', texte: this.tampon });
    this.tampon = '';
  }

  private lire(ligne: string): void {
    let m: any;
    try { m = JSON.parse(ligne); } catch { return; }
    switch (m.type) {
      case 'text': this.tampon += String(m.data ?? ''); break;
      case 'tool_call':
        this.vidanger();
        this.emettre({ type: 'outil', nom: String(m.toolName || m.title || 'outil'), resume: JSON.stringify(m.rawInput ?? {}).slice(0, 200) });
        break;
      case 'tool_call_update':
        if (m.status === 'failed') this.emettre({ type: 'resultat_outil', erreur: true, extrait: JSON.stringify(m.rawOutput ?? m.content ?? '').slice(0, 600) });
        break;
      case 'usage': {
        // Taille du contexte : entrée de la dernière réponse (non mise en cache + lue du cache).
        const u = m.usage || {};
        const ctx = (Number(u.input_tokens) || 0) + (Number(u.cache_read_input_tokens) || 0);
        if (ctx > 0) this.emettre({ type: 'contexte', tokens: ctx });
        break;
      }
      case 'end': {
        this.vidanger();
        this.finVue = true;
        if (m.sessionId) this.sessionExiste = true;
        const u = m.usage || {};
        // Abonnement : aucun coût facturé à l'usage (total_cost_usd du CLI = équivalent API, ignoré).
        if (u && Object.keys(u).length) this.emettre({ type: 'usage', usage: { input_tokens: Number(u.input_tokens) || 0, output_tokens: Number(u.output_tokens) || 0, cache_read_input_tokens: Number(u.cache_read_input_tokens) || 0, cache_creation_input_tokens: Number(u.cache_creation_input_tokens) || 0 }, cout_usd: 0 });
        if (m.error) this.emettre({ type: 'erreur', message: `grok : ${String(m.error).slice(0, 500)}` });
        this.occupe = false;
        this.emettre({ type: 'tour_fin', erreur: !tourReussi(m.stopReason) && !this.interrompu, sous_type: this.interrompu ? 'interrompu' : m.stopReason, duree_ms: Date.now() - this.debutTour, enchaine: this.file.length > 0 });
        break;
      }
      case 'error':
        this.vidanger();
        if (m.cwd || m.sessionId) this.sessionExiste = true; // la session a démarré avant l'erreur
        this.emettre({ type: 'erreur', message: `grok : ${String(m.message || JSON.stringify(m)).slice(0, 500)}` });
        break;
    }
  }

  /** Sortie du processus du tour : clôt le tour s'il n'a pas émis `end`, puis enchaîne la file ou termine la session. */
  private terminerTour(code: number): void {
    if (this.proc === undefined) return;
    this.proc = undefined;
    if (code === 0) this.sessionExiste = true;
    if (!this.finVue) {
      this.vidanger();
      this.occupe = false;
      this.emettre({ type: 'tour_fin', erreur: !this.interrompu, sous_type: this.interrompu ? 'interrompu' : `sortie_${code}`, duree_ms: Date.now() - this.debutTour, enchaine: this.file.length > 0 });
    }
    this.occupe = false;
    if (this.arretDemande) { this.finir(0); return; }
    this.vider();
  }

  interrompre(): void {
    if (!this.proc || this.proc.exitCode !== null) return;
    this.interrompu = true;
    this.proc.kill('SIGINT');
  }

  arreter(): void {
    this.arretDemande = true;
    this.file = [];
    const p = this.proc;
    if (!p || p.exitCode !== null) { this.finir(0); return; }
    p.kill('SIGTERM');
    // Le CLI peut mettre jusqu'à 10 s à arrêter son travail de fond après SIGTERM (doc headless) : SIGKILL après 15 s.
    setTimeout(() => { if (p.exitCode === null) p.kill('SIGKILL'); }, 15_000).unref();
  }
}
