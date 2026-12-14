/*
 * @id     cmscore.routes_system
 * @do     gerer_mise_a_jour_systeme
 * @role   orchestration
 * @layer  infra
 * @human  Section « Système » : état de la version, sauvegarde, mise à jour sûre (build-avant-bascule) avec mode maintenance, rollback et redémarrage — pour mettre le CMS à jour en prod sans tout casser.
 */
import { Router, type Request, type Response, type NextFunction } from 'express';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { ROOT_DIR } from '../env';
import { readSetting, writeSetting } from './settings';
import { exportSite } from '../lib/site-archive';

const router = Router();
const guard = [requireAuth, requirePermission('system.manage')] as const;
const NPM = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const BACKUP_DIR = path.join(ROOT_DIR, 'backups');
const underPm2 = !!(process.env.pm_id || process.env.PM2_HOME || process.env.PM2_USAGE);

// ── État de la mise à jour en cours (mémoire process, exposé par polling) ──
type Step = { at: string; line: string };
let running = false;
let log: Step[] = [];
let lastRun: { ok: boolean; startedAt: string; endedAt: string; action: string; message: string } | null = null;

const now = () => new Date().toISOString();
const push = (line: string) => { log.push({ at: now(), line }); if (log.length > 500) log = log.slice(-500); };

/**
 * Exécute une commande fixe (aucune entrée utilisateur interpolée) dans le
 * répertoire du projet, en journalisant chaque ligne. Rejette si code ≠ 0.
 */
function run(cmd: string, args: string[], opts: { timeoutMs?: number } = {}): Promise<void> {
  return new Promise((resolve, reject) => {
    push(`$ ${cmd} ${args.join(' ')}`);
    const child = spawn(cmd, args, { cwd: ROOT_DIR, env: process.env, shell: false });
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error(`Délai dépassé : ${cmd}`)); }, opts.timeoutMs ?? 10 * 60 * 1000);
    const onData = (b: Buffer) => String(b).split(/\r?\n/).forEach(l => l.trim() && push(l.trimEnd()));
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (e) => { clearTimeout(timer); reject(e); });
    child.on('close', (code) => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error(`${cmd} a échoué (code ${code})`)); });
  });
}

/** Capture la sortie d'une commande git (une ligne), sans jeter en cas d'échec. */
function git(args: string[]): Promise<string> {
  return new Promise((resolve) => {
    let out = '';
    const child = spawn('git', args, { cwd: ROOT_DIR, env: process.env, shell: false });
    child.stdout.on('data', (b) => { out += String(b); });
    child.on('error', () => resolve(''));
    child.on('close', () => resolve(out.trim()));
  });
}

async function gitStatus() {
  const [branch, commit, subject, dirtyRaw] = await Promise.all([
    git(['rev-parse', '--abbrev-ref', 'HEAD']),
    git(['rev-parse', '--short', 'HEAD']),
    git(['log', '-1', '--pretty=%s']),
    git(['status', '--porcelain']),
  ]);
  // Écart avec l'amont (si un amont est configuré).
  let behind = 0, ahead = 0, remote = '';
  const counts = await git(['rev-list', '--left-right', '--count', '@{upstream}...HEAD']);
  if (/^\d+\s+\d+$/.test(counts)) { const [b, a] = counts.split(/\s+/).map(Number); behind = b; ahead = a; }
  remote = await git(['config', '--get', 'remote.origin.url']);
  return { branch, commit, subject, dirty: dirtyRaw.length > 0, behind, ahead, remote: remote.replace(/\/\/[^@]+@/, '//') };
}

/** Sauvegarde complète du site (données + médias) dans backups/. */
async function backup(): Promise<string> {
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const { archive, tables, rows, uploads } = await exportSite();
  const name = `backup-${now().replace(/[:.]/g, '-')}.tar.gz`;
  fs.writeFileSync(path.join(BACKUP_DIR, name), archive);
  push(`Sauvegarde écrite : ${name} (${tables} tables, ${rows} lignes, ${uploads} fichiers)`);
  return name;
}

// ── État ──────────────────────────────────────────────────────────────────
router.get('/api/admin/system/status', ...guard, async (_req, res) => {
  const git = await gitStatus();
  let backups: string[] = [];
  try { backups = fs.existsSync(BACKUP_DIR) ? fs.readdirSync(BACKUP_DIR).filter(f => f.endsWith('.tar.gz')).sort().reverse().slice(0, 10) : []; } catch { /* ignore */ }
  res.json({
    version: readPkgVersion(),
    node: process.version,
    platform: process.platform,
    uptimeSeconds: Math.round(process.uptime()),
    underPm2,
    maintenance: readSetting('maintenance') === '1',
    running,
    git,
    prevCommit: readSetting('system_prev_commit') || '',
    backups,
    lastRun,
  });
});

/** Journal de la dernière opération (polling pendant une mise à jour). */
router.get('/api/admin/system/log', ...guard, (_req, res) => {
  res.json({ running, log, lastRun });
});

// ── Vérifier les mises à jour (git fetch + liste des commits entrants) ──
router.post('/api/admin/system/check', ...guard, async (_req, res) => {
  await git(['fetch', '--quiet']);
  const st = await gitStatus();
  let incoming: string[] = [];
  if (st.behind > 0) {
    const raw = await git(['log', '--oneline', '-20', 'HEAD..@{upstream}']);
    incoming = raw ? raw.split(/\r?\n/) : [];
  }
  res.json({ behind: st.behind, ahead: st.ahead, incoming });
});

// ── Sauvegarde à la demande ──
router.post('/api/admin/system/backup', ...guard, async (_req, res) => {
  try { const name = await backup(); res.json({ ok: true, name }); }
  catch (e: any) { res.status(500).json({ error: e?.message || 'Échec de la sauvegarde' }); }
});

// ── Mode maintenance (bascule) ──
router.post('/api/admin/system/maintenance', ...guard, async (req, res) => {
  const on = req.body?.on === true || req.body?.on === 1;
  await writeSetting('maintenance', on ? '1' : '0');
  res.json({ ok: true, maintenance: on });
});

/**
 * Mise à jour sûre — principe « build avant bascule » :
 *  1. mode maintenance + sauvegarde
 *  2. git pull --ff-only (jamais de merge : si l'historique a divergé, on s'arrête)
 *  3. npm install + npm run build
 *  4. si le build ÉCHOUE → on remet le dépôt sur le commit précédent et on NE
 *     redémarre PAS : l'ancien process continue de servir l'ancien build. Rien ne casse.
 *  5. si le build réussit → on lève la maintenance et on redémarre (sous PM2).
 */
router.post('/api/admin/system/update', ...guard, async (_req, res) => {
  if (running) { res.status(409).json({ error: 'Une mise à jour est déjà en cours.' }); return; }
  running = true; log = []; const startedAt = now();
  const prev = await git(['rev-parse', 'HEAD']);
  await writeSetting('system_prev_commit', prev);
  // Répond tout de suite : le client suit la progression via /system/log.
  res.json({ ok: true, started: true });

  const finish = (ok: boolean, message: string) => {
    lastRun = { ok, startedAt, endedAt: now(), action: 'update', message };
    running = false;
    push(ok ? `✓ ${message}` : `✗ ${message}`);
  };

  try {
    await writeSetting('maintenance', '1'); push('Mode maintenance activé.');
    await backup();
    push('Récupération du code…');
    await run('git', ['pull', '--ff-only']);
    push('Installation des dépendances…');
    await run(NPM, ['install', '--no-audit', '--no-fund']);
    push('Construction du front…');
    await run(NPM, ['run', 'build']);
    // Build OK → on peut basculer en toute sécurité.
    await writeSetting('maintenance', '0'); push('Mode maintenance levé.');
    if (underPm2) {
      finish(true, 'Mise à jour réussie — redémarrage (PM2)…');
      setTimeout(() => process.exit(0), 900); // PM2 relance avec le nouveau code ; les migrations sont idempotentes au boot.
    } else {
      finish(true, 'Mise à jour réussie — redémarrage manuel requis (hors PM2).');
    }
  } catch (e: any) {
    // Échec : on restaure le dépôt et on garde l'ancien build/process en ligne.
    push(`Échec : ${e?.message || e}. Restauration du dépôt sur ${prev.slice(0, 7)}…`);
    try { await run('git', ['reset', '--hard', prev]); } catch { /* best effort */ }
    await writeSetting('maintenance', '0'); push('Mode maintenance levé.');
    finish(false, 'Mise à jour annulée — l’ancienne version reste en ligne.');
  }
});

/** Rollback : revient au commit précédent enregistré, rebuild, puis redémarre. */
router.post('/api/admin/system/rollback', ...guard, async (_req, res) => {
  if (running) { res.status(409).json({ error: 'Opération déjà en cours.' }); return; }
  const target = readSetting('system_prev_commit');
  if (!target) { res.status(400).json({ error: 'Aucun commit précédent enregistré.' }); return; }
  running = true; log = []; const startedAt = now();
  res.json({ ok: true, started: true });
  try {
    await writeSetting('maintenance', '1'); push('Mode maintenance activé.');
    await backup();
    await run('git', ['reset', '--hard', target]);
    await run(NPM, ['install', '--no-audit', '--no-fund']);
    await run(NPM, ['run', 'build']);
    await writeSetting('maintenance', '0');
    lastRun = { ok: true, startedAt, endedAt: now(), action: 'rollback', message: `Retour à ${target.slice(0, 7)}` };
    running = false; push('✓ Rollback effectué.');
    if (underPm2) setTimeout(() => process.exit(0), 900);
  } catch (e: any) {
    await writeSetting('maintenance', '0');
    lastRun = { ok: false, startedAt, endedAt: now(), action: 'rollback', message: e?.message || 'Échec du rollback' };
    running = false; push(`✗ ${e?.message || e}`);
  }
});

/** Redémarrage manuel (sous PM2 : le process ressort et PM2 le relance). */
router.post('/api/admin/system/restart', ...guard, async (_req, res) => {
  if (!underPm2) { res.status(400).json({ error: 'Hors PM2 : redémarrage automatique indisponible. Relancez le process manuellement.' }); return; }
  res.json({ ok: true, restarting: true });
  push('Redémarrage demandé.'); setTimeout(() => process.exit(0), 700);
});

function readPkgVersion(): string {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8')).version || '0.0.0'; }
  catch { return '0.0.0'; }
}

/**
 * Middleware public : en mode maintenance, renvoie une page 503 sobre aux
 * visiteurs. Les chemins d'admin et d'authentification restent ouverts pour que
 * l'opérateur puisse suivre l'opération et lever la maintenance.
 */
export function maintenanceGate(req: Request, res: Response, next: NextFunction): void {
  if (readSetting('maintenance') !== '1') { next(); return; }
  const p = req.path;
  if (p.startsWith('/api/admin') || p.startsWith('/api/auth') || p.startsWith('/api/health') || p.startsWith('/assets') || p.startsWith('/uploads')) { next(); return; }
  res.status(503).type('html').send(
    `<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">` +
    `<title>Maintenance</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;` +
    `font-family:system-ui,sans-serif;background:#0c0f16;color:#eaf0fb}div{text-align:center;padding:24px}` +
    `h1{font-weight:800;margin:0 0 8px}p{color:#a9b6cf}</style>` +
    `<div><h1>Maintenance en cours</h1><p>Le site sera de retour dans un instant.</p></div></html>`
  );
}

export default router;
