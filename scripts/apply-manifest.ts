/*
 * @id     cmscore.scripts_apply_manifest
 * @do     fournir_apply_manifest
 * @role   config
 * @layer  infra
 * @human  module — module « apply-manifest ».
 */
/* Applique cms-core.config.json a la base : profil, modules, marque, acces.

   Le manifeste est normalement applique UNE SEULE FOIS, a la creation de la base ;
   ensuite l'administration fait foi. Ce script permet de le rejouer volontairement,
   par exemple apres avoir change de profil dans le fichier.

   Usage :
     npm run apply:manifest              -> n'agit que si jamais applique
     npm run apply:manifest -- --force   -> ECRASE les reglages actuels */
import { applyManifest, readManifest } from '../server/lib/manifest';
import { primeSettings } from '../server/routes/settings';
import { initDb, closeDb } from '../server/db/client';

async function main() {
  const force = process.argv.includes('--force');
  await initDb();
  await primeSettings();

  const manifest = readManifest();
  console.log(`Projet « ${manifest.identity.name} » — profil declare : ${manifest.profile}`);

  const applied = await applyManifest({ force });
  if (!applied) {
    console.log('· Manifeste deja applique : aucun changement.');
    console.log('  Utilise --force pour ecraser les reglages actuels.');
    return;
  }
  console.log(`✓ Applique. Modules actifs : ${applied.modules.join(', ') || 'aucun (noyau seul)'}`);
  console.log(`  Marque : ${applied.brandName}`);
  console.log('  Redemarre le serveur pour recharger les reglages en memoire.');
}

main().then(() => closeDb()).catch(async (e) => {
  console.error('✗', e.message);
  await closeDb().catch(() => {});
  process.exit(1);
});
