/*
 * @id     cmscore.exe_provision_pg
 * @do     provisionner_postgres_portable
 * @role   orchestration
 * @layer  infra
 * @human  Amorçage turnkey de PostgreSQL pour l'exe : détecte une base joignable, sinon télécharge les binaires portables, initialise le cluster, démarre le serveur (localhost, port dédié) et crée la base cms_core — sans installation administrateur.
 */
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import { spawn } from 'node:child_process';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const PG_VERSION = process.env.CMS_PG_VERSION || '16.9-1';
const PG_URL = process.env.CMS_PG_URL || `https://get.enterprisedb.com/postgresql/postgresql-${PG_VERSION}-windows-x64-binaries.zip`;

const noop = () => {};
/** Teste si un port TCP accepte une connexion (base déjà en écoute ?). */
function tcpOpen(host, port, timeout = 800) {
  return new Promise((resolve) => {
    const s = net.connect({ host, port });
    const done = (v) => { s.destroy(); resolve(v); };
    s.setTimeout(timeout);
    s.once('connect', () => done(true));
    s.once('timeout', () => done(false));
    s.once('error', () => done(false));
  });
}

/** Lance une commande et résout {code} ; journalise stdout/stderr ligne à ligne. */
function run(cmd, args, { log = noop, env } = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { env: env || process.env, shell: false, windowsHide: true });
    const onData = (b) => String(b).split(/\r?\n/).forEach((l) => l.trim() && log('  ' + l.trimEnd()));
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', reject);
    // 'exit' (fin du process) et non 'close' (fermeture des flux) : pg_ctl lance
    // « postgres » en petit-enfant qui hérite des pipes et les garde ouverts, ce
    // qui empêcherait 'close' de se déclencher (le démarrage semblerait figé).
    child.on('exit', (code) => (code === 0 ? resolve(0) : reject(new Error(`${path.basename(cmd)} a échoué (code ${code})`))));
  });
}

/** Télécharge les binaires portables avec progression. */
async function download(zipPath, log) {
  log(`Téléchargement de PostgreSQL ${PG_VERSION}…`);
  const res = await fetch(PG_URL);
  if (!res.ok || !res.body) throw new Error(`Téléchargement impossible (HTTP ${res.status})`);
  const total = Number(res.headers.get('content-length') || 0);
  let done = 0, lastPct = -5;
  const reader = res.body.getReader();
  const out = fs.createWriteStream(zipPath);
  const src = new Readable({ read() {} });
  (async () => {
    for (;;) {
      const { done: d, value } = await reader.read();
      if (d) break;
      done += value.length;
      src.push(Buffer.from(value));
      const pct = total ? Math.floor((done / total) * 100) : -1;
      if (pct >= lastPct + 5) { lastPct = pct; log(`  …${pct}% (${(done / 1e6).toFixed(0)}/${(total / 1e6).toFixed(0)} Mo)`); }
    }
    src.push(null);
  })().catch((e) => src.destroy(e));
  await pipeline(src, out);
  log('Téléchargement terminé.');
}

/** Extrait le zip via Expand-Archive (natif Windows) dans le dossier racine. */
async function extract(zipPath, root, log) {
  log('Extraction des binaires…');
  await run('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    `Expand-Archive -Path '${zipPath}' -DestinationPath '${root}' -Force`], { log });
  log('Extraction terminée.');
}

/**
 * Garantit qu'une base PostgreSQL est prête et renvoie la config de connexion.
 *  root : dossier de travail (celui de l'exe). port : port dédié (défaut 55432).
 */
export async function ensurePostgres({ root, port = Number(process.env.CMS_PG_PORT || 55432), log = noop } = {}) {
  const host = '127.0.0.1';
  const conn = { host, port, user: 'postgres', password: '', database: 'cms_core' };

  // 0. Une base est-elle déjà joignable sur ce port ? (install existante)
  if (await tcpOpen(host, port)) { log(`PostgreSQL déjà en écoute sur ${host}:${port} — réutilisé.`); return { ...conn, managed: false, stop: noop }; }

  const pgDir = path.join(root, 'pgsql');
  const dataDir = path.join(root, 'pgdata');
  const logFile = path.join(root, 'pg.log');
  const bin = (n) => path.join(pgDir, 'bin', `${n}.exe`);

  // 1. Binaires présents ? sinon télécharger + extraire.
  if (!fs.existsSync(bin('pg_ctl'))) {
    const zipPath = path.join(root, `postgresql-${PG_VERSION}.zip`);
    if (!fs.existsSync(zipPath)) await download(zipPath, log);
    await extract(zipPath, root, log);
    try { fs.rmSync(zipPath); } catch { /* garde le zip si suppression impossible */ }
  } else { log('Binaires PostgreSQL déjà présents.'); }

  // 2. Cluster initialisé ? sinon initdb (auth « trust » en local, superutilisateur postgres).
  if (!fs.existsSync(path.join(dataDir, 'PG_VERSION'))) {
    log('Initialisation du cluster (initdb)…');
    fs.mkdirSync(dataDir, { recursive: true });
    await run(bin('initdb'), ['-D', dataDir, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--locale=C'], { log });
  } else { log('Cluster déjà initialisé.'); }

  // 3. Démarrer le serveur, lié à localhost, sur le port dédié.
  log(`Démarrage de PostgreSQL sur ${host}:${port}…`);
  await run(bin('pg_ctl'), ['start', '-D', dataDir, '-w', '-l', logFile,
    '-o', `-p ${port} -c listen_addresses=127.0.0.1`], { log });

  // 4. Créer la base cms_core (createdb direct ; l'erreur « existe déjà » est ignorée).
  log('Vérification de la base cms_core…');
  await new Promise((resolve) => {
    let err = '';
    const c = spawn(bin('createdb'), ['-h', host, '-p', String(port), '-U', 'postgres', 'cms_core'], { shell: false, windowsHide: true });
    c.stderr.on('data', (b) => (err += String(b)));
    c.on('error', () => resolve());
    c.on('exit', (code) => {
      if (code === 0) log('Base cms_core créée.');
      else if (/exist/i.test(err)) log('Base cms_core déjà présente.');
      else log('createdb: ' + (err.trim() || `code ${code}`));
      resolve();
    });
  });

  const stop = () => { try { spawn(bin('pg_ctl'), ['stop', '-D', dataDir, '-m', 'fast'], { shell: false, windowsHide: true }); } catch { /* best effort */ } };
  return { ...conn, managed: true, dataDir, bin, stop };
}
