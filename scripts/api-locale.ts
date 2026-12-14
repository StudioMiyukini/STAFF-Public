/*
 * @id     staff.scripts.api_locale
 * @do     appeler_api_staff_en_local
 * @role   exploitation
 * @layer  outil
 * @human  Staff : appel ponctuel de l'API /api/staff depuis le serveur, sans le compte de l’opérateur (voir lib-api.ts).
 *
 *   cd apps/staff && ../../node_modules/.bin/tsx scripts/api-locale.ts POST /api/staff/sessions fichier.json
 *   (le 3e argument est un fichier JSON de corps, ou du JSON en ligne)
 */
import fs from 'node:fs';
import { ouvrirApi } from './lib-api';

const [methode = 'GET', chemin = '/api/staff/etat', corpsArg] = process.argv.slice(2);
const corps = corpsArg ? (fs.existsSync(corpsArg) ? fs.readFileSync(corpsArg, 'utf8') : corpsArg) : undefined;
const api = await ouvrirApi();
try {
  const r = await api.appel(methode, chemin, corps);
  console.log(r.statut, JSON.stringify(r.donnees).slice(0, 4000));
} finally { await api.fermer(); }
