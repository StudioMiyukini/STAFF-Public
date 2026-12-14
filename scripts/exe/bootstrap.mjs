/*
 * @id     cmscore.exe_bootstrap
 * @do     amorcer_exe_autonome
 * @role   orchestration
 * @layer  infra
 * @human  Amorce de l'exécutable autonome : détermine le dossier de l'exe, provisionne PostgreSQL (téléchargement/installation au besoin), extrait le front embarqué, fixe la configuration minimale puis démarre le CMS.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { ensurePostgres } from './provision-pg.mjs';

/** Vrai si on tourne dans un exécutable empaqueté (SEA). */
function inSea() { try { return require('node:sea').isSea(); } catch { return false; } }

/** Extrait le front embarqué (asset « client ») vers <root>/dist/client au premier lancement. */
function extractClient(root, log) {
  const dest = path.join(root, 'dist', 'client');
  if (fs.existsSync(path.join(dest, 'index.html'))) return; // déjà extrait
  let raw;
  try { raw = Buffer.from(require('node:sea').getRawAsset('client')); } catch { return; } // pas d'asset (dev)
  log('Extraction du front embarqué…');
  const files = JSON.parse(zlib.gunzipSync(raw).toString('utf8'));
  for (const [rel, b64] of Object.entries(files)) {
    const p = path.join(dest, rel);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, Buffer.from(b64, 'base64'));
  }
  log(`Front extrait (${Object.keys(files).length} fichiers).`);
}

async function main() {
  // Dossier de travail = dossier de l'exe empaqueté ; en dev (non SEA) = dossier courant.
  const root = inSea() ? path.dirname(process.execPath) : process.cwd();
  const log = (m) => console.log('[setup] ' + m);
  log(`Dossier de travail : ${root}`);

  // Configuration minimale : servir le front, http local (pas de HTTPS ici).
  process.env.CMS_ROOT = root;
  process.env.NODE_ENV = process.env.NODE_ENV || 'production';
  process.env.SERVE_STATIC = '1';
  process.env.COOKIE_SECURE = process.env.COOKIE_SECURE || '0';
  process.env.PORT = process.env.PORT || '3470';
  if (!process.env.CMS_ADMIN_PASSWORD) process.env.CMS_ADMIN_PASSWORD = 'changeme'; // évite le fail-fast prod ; à changer au 1er login

  extractClient(root, log);

  // PostgreSQL turnkey : détecte, sinon télécharge/installe/initialise/démarre + crée la base.
  const pg = await ensurePostgres({ root, log });
  process.env.PGHOST = pg.host;
  process.env.PGPORT = String(pg.port);
  process.env.PGUSER = pg.user;
  process.env.PGPASSWORD = pg.password;
  process.env.PGDATABASE = pg.database;
  log(`Base prête sur ${pg.host}:${pg.port}/${pg.database}${pg.managed ? ' (gérée par l’exe)' : ' (existante)'}.`);

  // Arrêt propre de PostgreSQL quand l'exe se ferme.
  const cleanup = () => { try { pg.stop && pg.stop(); } catch { /* rien */ } };
  process.on('SIGINT', () => { cleanup(); process.exit(0); });
  process.on('SIGTERM', () => { cleanup(); process.exit(0); });
  process.on('exit', cleanup);

  log('Démarrage du CMS…');
  await import('../../server/index.ts'); // inliné par esbuild ; env.ts s'évalue ici avec la config DB en place.
}

main().catch((err) => { console.error('[setup] échec fatal :', err); process.exit(1); });
