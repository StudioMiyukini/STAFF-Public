/*
 * @id     cmscore.scripts_import_site
 * @do     fournir_import_site
 * @role   orchestration
 * @layer  infra
 * @human  module — module « import-site ».
 */
/* Restaure une archive produite par « npm run export » dans la base courante.
   Fonctionne SERVEUR ARRETE. Les donnees existantes sont REMPLACEES.

   Usage : npm run import -- ./export/site-2026-08-06.tar.gz */
import fs from 'node:fs';
import path from 'node:path';
import { importSite } from '../server/lib/site-archive';
import { initDb, closeDb } from '../server/db/client';
import { DB_NAME } from '../server/env';

async function main() {
  const arg = process.argv[2];
  if (!arg) {
    console.error('Usage : npm run import -- <archive.tar.gz>');
    process.exit(1);
  }
  const file = path.resolve(arg);
  if (!fs.existsSync(file)) {
    console.error('✗ Introuvable : ' + file);
    process.exit(1);
  }

  // Le schema doit exister avant la restauration (base neuve = duplication de site).
  await initDb();
  const stats = await importSite(fs.readFileSync(file));
  console.log(`✓ Restauré dans « ${DB_NAME} » : ${stats.tables} tables, ${stats.rows} lignes, ${stats.uploads} médias.`);
  console.log('  Redémarre le serveur pour recharger les réglages en mémoire.');
}

main().then(() => closeDb()).catch(async (e) => {
  console.error('✗ Import impossible :', e.message);
  await closeDb().catch(() => {});
  process.exit(1);
});
