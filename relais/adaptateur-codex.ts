/*
 * @id     staff.relais.codex
 * @do     piloter_codex_app_server
 * @role   adaptateur
 * @layer  relais
 * @human  Staff : pilote `codex app-server` (JSON-RPC stdio) — thread, tours, approbations relayées au hub, usage et limites d'abonnement.
 */
import { spawn, type ChildProcess } from 'node:child_process';
import readline from 'node:readline';
import path from 'node:path';
import fs from 'node:fs';
import type { Adaptateur, ConfigSession, Emettre, ImageTour } from './types';
import { estConfine } from '../shared/confinement';
import { ENV_INTERNES, nomEnvPermis } from '../shared/env-noms';

/**
 * Binaire Codex en CHEMIN ABSOLU, résolu avec le PATH du relais hors ~/.local/bin (où traînait un ancien codex 0.164
 * qui refuse le modèle par défaut du compte ChatGPT). Le PATH des sessions met ~/.local/bin en DERNIER.
 */
const CODEX = process.env.STAFF_CODEX_BIN || (() => {
  for (const d of (process.env.PATH || '').split(':')) {
    const f = path.join(d, 'codex');
    if (d && !d.includes('.local/bin') && fs.existsSync(f)) return f;
  }
  return '/usr/bin/codex';
})();
const ICI = path.dirname(new URL(import.meta.url).pathname);
const HUB = () => process.env.EQ_HUB_LOCAL || 'http://127.0.0.1:3530';

/**
 * Variables de session transmises à Codex (défense en profondeur, le hub filtre déjà) : internes de Staff (EQ_*)
 * ou noms applicatifs permis — jamais LD_*, DYLD_*, NODE_OPTIONS, BASH_ENV, PYTHON*, GCONV_PATH, IFS… Pur.
 */
export function variablesSessionCodex(envSession: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(envSession || {})) if (ENV_INTERNES.has(k) || nomEnvPermis(k)) out[k] = String(v);
  return out;
}

export class AdaptateurCodex implements Adaptateur {
  occupe = false;
  private proc?: ChildProcess;
  private seq = 0;
  private attente = new Map<number, { ok: (v: any) => void; ko: (e: any) => void }>();
  private threadId: string | null = null;
  private turnId: string | null = null;
  private file: Array<{ texte: string; messages: number[]; images?: ImageTour[] }> = [];
  private pret = false;
  private arretDemande = false;
  private stderr = '';
  /** Fichiers touchés par chaque item fileChange (la demande d'approbation v2 ne donne que l'itemId). */
  private fichiersItem = new Map<string, string[]>();

  private fini = false;
  private echecInit = false;

  constructor(private cfg: ConfigSession, private emettre: Emettre) {}

  private finir(code: number): void {
    if (this.fini) return;
    this.fini = true;
    this.occupe = false;
    this.emettre({ type: 'fin', code, stderr: this.stderr.slice(-800) });
  }

  private req(method: string, params: unknown): Promise<any> {
    const id = ++this.seq;
    return new Promise((ok, ko) => {
      this.attente.set(id, { ok, ko });
      this.proc!.stdin!.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }
  private repondre(id: number | string, result: unknown): void {
    this.proc?.stdin?.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
  }

  demarrer(): void {
    const binLocal = path.join(process.env.HOME || '', '.local/bin');
    // Liste blanche : jamais l'environnement complet du relais. Codex a besoin de HOME (auth dans ~/.codex) et du PATH.
    const base: Record<string, string> = {};
    for (const k of ['HOME', 'USER', 'LOGNAME', 'LANG', 'LC_ALL', 'TERM', 'TMPDIR', 'SHELL', 'TZ']) if (process.env[k]) base[k] = process.env[k]!;
    const env = { ...base, ...variablesSessionCodex(this.cfg.env), PATH: `${path.resolve(ICI, '../eq')}:${(process.env.PATH || '').split(':').filter((d) => d && !d.includes('.local/bin')).join(':')}:${binLocal}` };
    this.proc = spawn(CODEX, ['app-server'], { cwd: this.cfg.dossier, env, stdio: ['pipe', 'pipe', 'pipe'] });
    this.proc.stderr!.on('data', (d) => { this.stderr = (this.stderr + d.toString()).slice(-4000); });
    this.proc.stdin!.on('error', () => undefined);
    readline.createInterface({ input: this.proc.stdout! }).on('line', (l) => this.lire(l));
    this.proc.on('exit', (code) => this.finir(this.echecInit ? 1 : this.arretDemande ? 0 : (code ?? -1)));
    // Échec du lancement (dossier ou binaire absent) : `error` sans `exit` → fin en erreur, jamais de plantage du relais.
    this.proc.on('error', (e) => {
      this.emettre({ type: 'erreur', message: `lancement codex : ${e.message}` });
      for (const h of this.attente.values()) h.ko(e);
      this.attente.clear();
      this.finir(-1);
    });
    // Échec de l'initialisation ou de la reprise du thread : fin NON nulle (le hub passe en « erreur », pas en « pause »).
    void this.initialiser().catch((e) => {
      this.emettre({ type: 'erreur', message: `codex : ${e?.message || JSON.stringify(e)}` });
      this.echecInit = true;
      const p = this.proc;
      if (!p || p.exitCode !== null) { this.finir(1); return; }
      p.stdin?.end();
      p.kill('SIGTERM');
      setTimeout(() => { if (p.exitCode === null) p.kill('SIGKILL'); }, 5000).unref();
    });
  }

  private async initialiser(): Promise<void> {
    await this.req('initialize', { clientInfo: { name: 'staff', title: 'Staff', version: '0.1.0' }, capabilities: { experimentalApi: false, requestAttestation: false } });
    this.proc!.stdin!.write(JSON.stringify({ jsonrpc: '2.0', method: 'initialized', params: {} }) + '\n');
    const c = this.cfg.codex || {};
    // `eq` parle au hub en HTTP local : le bac à sable doit laisser passer le réseau et l'environnement (EQ_*).
    // Réseau du bac à sable : selon le profil (sans réseau, `eq` ne joint pas le hub ; la bouche `>> dest:` reste disponible).
    // Commandes du shell : variables du noyau + EQ_* + secrets_env du profil, rien d'autre.
    const config = {
      'sandbox_workspace_write.network_access': !!c.reseau,
      // Racines inscriptibles en plus (profil) : « ~/ » est résolu sur HOME.
      'sandbox_workspace_write.writable_roots': (c.ecriture_en_plus || []).map((d: string) => d.startsWith('~/') ? path.join(process.env.HOME || '', d.slice(2)) : d),
      // « all » + include_only : « core » retirait les secrets_env (et EQ_*) AVANT le filtre, d'où GEN_JETON absent
      // des sessions codex (constat Atelier sprites, 2026-12-01). include_only reste la seule liste autorisée ;
      // ignore_default_excludes car les exclusions par défaut (*KEY*, *SECRET*, *TOKEN*) retireraient EQ_TOKEN.
      'shell_environment_policy.inherit': 'all',
      'shell_environment_policy.ignore_default_excludes': true,
      'shell_environment_policy.include_only': ['PATH', 'HOME', 'LANG', 'TERM', 'TMPDIR', 'EQ_*', ...(this.cfg.noms_secrets || [])],
    };
    // Politique « full auto mise à part refus explicite » : Codex soumet chaque commande au hub, qui l'autorise
    // d'office sauf interdit (aucune demande à l'humain). `never` empêcherait le hub de refuser les interdits.
    const commun = { cwd: this.cfg.dossier, approvalPolicy: 'untrusted', sandbox: c.sandbox || 'workspace-write', model: c.model || null, config };
    const th = this.cfg.reprise
      ? await this.req('thread/resume', { threadId: this.cfg.reprise, ...commun })
      : await this.req('thread/start', { ...commun, developerInstructions: this.cfg.consigne, ephemeral: false });
    this.threadId = th.thread.id;
    // Quota au démarrage (sans attendre la fin d'un tour) ; sans effet si la méthode n'existe pas.
    void this.req('account/rateLimits/read', null).then((r) => this.limites(r?.rateLimits)).catch(() => undefined);
    this.emettre({ type: 'init', cli_session_id: this.threadId, modele: c.model });
    this.pret = true;
    if (this.cfg.premier) this.file.push({ texte: this.cfg.premier, messages: [] });
    this.vider();
  }

  private lire(ligne: string): void {
    let m: any;
    try { m = JSON.parse(ligne); } catch { return; }
    if (m.id !== undefined && !m.method) {
      const h = this.attente.get(m.id); this.attente.delete(m.id);
      if (h) (m.error ? h.ko(m.error) : h.ok(m.result));
      return;
    }
    if (m.id !== undefined && m.method) { void this.requeteServeur(m); return; }
    const p = m.params || {};
    switch (m.method) {
      case 'turn/started': this.turnId = p.turn?.id ?? null; break;
      case 'item/started':
        if (p.item?.type === 'fileChange') this.fichiersItem.set(p.item.id, (p.item.changes || []).map((c: any) => String(c.path)));
        break;
      case 'item/completed': {
        const it = p.item || {};
        if (it.type === 'agentMessage' && it.text?.trim()) this.emettre({ type: 'texte', texte: it.text });
        else if (it.type === 'commandExecution') this.emettre({ type: 'outil', nom: 'commande', resume: String(it.command || '').slice(0, 200) });
        else if (it.type === 'fileChange') this.emettre({ type: 'outil', nom: 'fichiers', resume: (it.changes || []).map((c: any) => c.path).join(', ').slice(0, 200) });
        else if (it.type === 'imageGeneration' || it.type === 'imageGenerationCall') this.emettre({ type: 'outil', nom: 'image', resume: String(it.savedPath || it.path || it.prompt || '').slice(0, 200) });
        break;
      }
      case 'thread/tokenUsage/updated': {
        const l = p.tokenUsage?.last || {};
        const cache = Number(l.cachedInputTokens) || 0;
        this.emettre({ type: 'usage', usage: { input_tokens: Math.max(0, (Number(l.inputTokens) || 0) - cache), output_tokens: Number(l.outputTokens) || 0, cache_read_input_tokens: cache, cache_creation_input_tokens: Number(l.cacheWriteInputTokens) || 0 }, cout_usd: 0 });
        const tot = p.tokenUsage?.total;
        if (tot) this.emettre({ type: 'contexte', tokens: Number(l.inputTokens) || 0 });
        break;
      }
      case 'account/rateLimits/updated': this.limites(p.rateLimits); break;
      case 'turn/completed':
        this.occupe = false; this.turnId = null;
        this.emettre({ type: 'tour_fin', erreur: p.turn?.status === 'failed', sous_type: p.turn?.status, enchaine: this.file.length > 0 });
        this.vider();
        break;
      case 'error':
        this.emettre({ type: 'erreur', message: JSON.stringify(p).slice(0, 500) });
        break;
    }
  }

  /** Quota Codex (primary ≈ 5 h, secondary ≈ 7 j) : toujours remonté au hub (`codex` brut, lu par quota.ts). */
  private limites(rl: any): void {
    if (!rl) return;
    const pr = rl.primary;
    const max = Math.max(Number(pr?.usedPercent) || 0, Number(rl.secondary?.usedPercent) || 0);
    const statut = max >= 100 ? 'rejected' : max >= 80 ? 'allowed_warning' : 'allowed';
    this.emettre({ type: 'limite', statut, reinit: pr?.resetsAt, genre: 'codex', pourcent: max, codex: rl });
  }

  /** Approbations Codex → même circuit que le hook Claude : /v1/permissions du hub (décision humaine). */
  private async requeteServeur(m: any): Promise<void> {
    const p = m.params || {};
    const approbation = /requestApproval$|Approval$/.test(m.method);
    if (!approbation) { this.repondre(m.id, {}); return; }
    const outil = m.method.includes('fileChange') || m.method === 'applyPatchApproval' ? 'Edit' : 'Bash';
    let entree: Record<string, unknown>;
    if (outil === 'Bash') {
      entree = { command: String(p.command || '').replace(/^\/bin\/bash -lc '(.*)'$/s, '$1'), description: p.reason };
    } else {
      const fichiers = p.fileChanges ? Object.keys(p.fileChanges) : (this.fichiersItem.get(p.itemId) ?? []);
      // Confinement par chemins réels (un lien symbolique du dossier vers ailleurs ne permet pas d'écrire dehors).
      const dedans = (f: string) => estConfine(this.cfg.dossier, f);
      const hors = [...fichiers, ...(p.grantRoot ? [p.grantRoot] : [])].filter((f) => !dedans(f));
      if (hors.length || !fichiers.length && !p.grantRoot) {
        this.emettre({ type: 'erreur', message: `patch refusé : ${hors.length ? 'chemins hors du dossier de la session (' + hors.join(', ') + ')' : 'liste des fichiers inconnue'}` });
        this.repondre(m.id, { decision: m.method === 'applyPatchApproval' ? 'denied' : 'decline' });
        return;
      }
      entree = { file_paths: fichiers, ...(p.grantRoot ? { grant_root_ecriture_pour_la_session: p.grantRoot } : {}), description: p.reason };
    }
    const decision = await demanderPermission(this.cfg.env.EQ_TOKEN, outil, entree);
    const v1 = m.method === 'applyPatchApproval' || m.method === 'execCommandApproval';
    this.repondre(m.id, { decision: decision === 'allow' ? (v1 ? 'approved' : 'accept') : (v1 ? 'denied' : 'decline') });
  }

  envoyer(texte: string, messages: number[], images: ImageTour[] = []): void {
    this.file.push({ texte, messages, images });
    this.vider();
  }

  private vider(): void {
    if (!this.pret || this.occupe || !this.file.length || !this.threadId) return;
    const lot = this.file.splice(0);
    this.occupe = true;
    this.emettre({ type: 'tour_debut' });
    const c = this.cfg.codex || {};
    void this.req('turn/start', { threadId: this.threadId, input: [{ type: 'text', text: lot.map((x) => x.texte).join('\n\n'), text_elements: [] }, ...lot.flatMap((x) => x.images ?? []).map((i) => ({ type: 'localImage', path: i.chemin }))], effort: c.effort || null })
      .catch((e) => {
        // Tour refusé : on le CLÔT (tour_fin en erreur), sinon le hub croit le tour en cours à jamais.
        this.occupe = false;
        this.emettre({ type: 'erreur', message: `turn/start : ${JSON.stringify(e).slice(0, 300)}` });
        this.emettre({ type: 'tour_fin', erreur: true, sous_type: 'turn_start_refuse' });
        this.vider();
      });
    const ids = lot.flatMap((x) => x.messages);
    if (ids.length) this.emettre({ type: '__livre', messages: ids });
  }

  interrompre(): void {
    if (this.threadId && this.turnId) void this.req('turn/interrupt', { threadId: this.threadId, turnId: this.turnId }).catch(() => undefined);
  }

  arreter(): void {
    this.arretDemande = true;
    const p = this.proc;
    if (!p || p.exitCode !== null) return;
    p.stdin?.end();
    p.kill('SIGTERM');
    setTimeout(() => { if (p.exitCode === null) p.kill('SIGKILL'); }, 5000).unref();
  }
}

/** Long-poll de la décision sur le hub (même API que le hook Claude). Refus si le hub ne répond pas. */
export async function demanderPermission(jeton: string, outil: string, entree: Record<string, unknown>): Promise<'allow' | 'deny'> {
  const h = { authorization: `Bearer ${jeton}`, 'content-type': 'application/json' };
  try {
    const r = await (await fetch(`${HUB()}/v1/permissions`, { method: 'POST', headers: h, body: JSON.stringify({ outil, entree }) })).json() as any;
    if (r.decision) return r.decision === 'allow' ? 'allow' : 'deny';
    const fin = Date.now() + 840_000;
    while (Date.now() < fin) {
      const d = await (await fetch(`${HUB()}/v1/permissions/${r.id}?attendre=50`, { headers: h })).json() as any;
      if (d.decision === 'allow' || d.decision === 'deny') return d.decision;
    }
    await fetch(`${HUB()}/v1/permissions/${r.id}/expirer`, { method: 'POST', headers: h }).catch(() => undefined);
  } catch { /* hub injoignable → refus */ }
  return 'deny';
}
