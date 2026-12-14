/*
 * @id     cmscore.scripts_export_site
 * @do     fournir_export_site
 * @role   orchestration
 * @layer  infra
 * @human  module — module « export-site ».
 */
/* Sauvegarde complete du site (donnees + medias) en un fichier .tar.gz.
   Fonctionne SERVEUR ARRETE : utile pour une tache planifiee ou un cron.

   Usage :
     npm run export                       -> export/site-AAAA-MM-JJ.tar.gz
     npm run export -- /chemin/fichier.tar.gz */
import fs from 'node:fs';
import path from 'node:path';
import { exportSite } from '../server/lib/site-archive';
import { closeDb } from '../server/db/client';
import { ROOT_DIR, DB_NAME } from '../server/env';

async function main() {
  const stamp = new Date().toISOString().slice(0, 10);
  const target = process.argv[2]
    ? path.resolve(process.argv[2])
    : path.join(ROOT_DIR, 'export', `site-${stamp}.tar.gz`);

  const { archive, tables, rows, uploads } = await exportSite();
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, archive);

  const mo = (archive.length / 1024 / 1024).toFixed(2);
  console.log(`✓ Base « ${DB_NAME} » exportée : ${tables} tables, ${rows} lignes, ${uploads} médias.`);
  console.log(`  ${target} (${mo} Mo)`);
}

main().then(() => closeDb()).catch(async (e) => {
  console.error('✗ Export impossible :', e.message);
  await closeDb().catch(() => {});
  process.exit(1);
});
