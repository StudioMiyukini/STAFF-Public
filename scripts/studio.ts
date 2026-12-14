/*
 * @id     staff.scripts.studio
 * @do     piloter_une_equipe
 * @role   exploitation
 * @layer  outil
 * @human  Staff : lance, met en pause, reprend, arrête ou affiche toute une équipe d'agents décrite par un fichier JSON (ex. Studio-Démo).
 *
 *   cd apps/staff && npm run studio -- /opt/staff/espace/studio-demo/studio.json lancer|raz-budgets|pause|reprendre|arreter|etat [--seulement nom1,nom2]
 *   raz-budgets : remet à zéro le compteur de budget (nouvelle période ; l'historique de consommation est conservé).
 *   renouveler <nom> : archive la session et en recrée une neuve (même nom, rôle courant, dossier, env, secrets_env ; mission du fichier
 *                      + ligne de reprise vers le fichier `suivi` de la session ; compteur de budget à 0).
 *
 * Fichier d'équipe :
 *   { "equipe": "studio-demo", "dossier": "/opt/staff/espace/studio-demo",
 *     "sessions": [ { "nom": "demo-cm", "profil_id": "community-manager", "mission": "briefs/cm.md",
 *                     "budget_tokens": 400000, "secrets_env": { "SNS_TOKEN": "/opt/staff/.secrets/…" }, "env": { "CLE": "valeur" }, "dossier": "…" } ] }
 * `mission` = chemin (relatif au dossier de l'équipe) d'un fichier de brief, ou texte direct.
 * Veilleur (facultatif) : au niveau de l'équipe `"veille": { "actif": true, "inactivite_min": 5, "relance_min": 5, "battement_min": 15 }`
 * et `"superviseur": "<nom>"` (sinon le chef-projet) ; par session `"veille": { "actif": false }` ou d'autres délais.
 * Au niveau de l'équipe seulement : `"equipe_figee_min": 30` (alerte « équipe figée », 0 = jamais), `"alerte_fait": true` (alerte « tout est
 * fait »), `"sitrep_min": 60` (point au superviseur et à principal, 0 = jamais), `"nuit": { "debut": "00:00", "fin": "06:00", "facteur": 2,
 * "push": "critique" }` (la nuit : délais ×facteur, notification seulement si l'incident est critique).
 * Arborescence (facultatif) : par session `"parent": "<nom>"` (se ranger sous une autre session de l'équipe) ou
 * `"rang": "chef" | "production" | "qualite" | "communication" | "autres"` ; sinon déduit du rôle.
 * Renouvellement automatique (facultatif, inactif par défaut) : au niveau de l'équipe ou d'une session
 * `"auto_renouvellement": { "actif": true, "max_par_jour": 3, "plafond_tokens_equipe": 4000000, "attente_min": 10, "delai_min": 5,
 *                            "objectifs": [{ "id": "v1", "texte": "V1 jouable en ligne", "fait": false }] }` (appliqué par `lancer`).
 * Rotation de contexte (facultatif) par session : `"rotation": { "seuil_contexte": 0.4, "max_par_jour": 12, "plafond_tokens_lignee": 20000000 }`
 * (fusionnée à celle du rôle, gardée au renouvellement).
 */
import fs from 'node:fs';
import path from 'node:path';
import { ouvrirApi } from './lib-api';

interface DefSession { nom: string; profil_id: string; mission: string; budget_tokens?: number; secrets_env?: Record<string, string>; env?: Record<string, string>; dossier?: string; projet?: string; suivi?: string; reveils?: string[]; nuit?: { de: string; a: string } | null; veille?: Veille | null; parent?: string | null; rang?: string | null; auto_renouvellement?: Renouvellement | null; rotation?: Rotation }
/** Rotation de contexte propre à la session (fusionnée à celle du rôle) : seuil (fraction de 200 k), bornes de la lignée sur 24 h. */
interface Rotation { seuil_contexte?: number; max_par_jour?: number; plafond_tokens_lignee?: number }
/** Renouvellement automatique (voir veilleur.normaliserRenouvellement) ; inactif par défaut. */
interface Renouvellement { actif?: boolean; max_par_jour?: number; plafond_tokens_equipe?: number; attente_min?: number; delai_min?: number; objectifs?: Array<{ id?: string; texte: string; fait?: boolean } | string> }
/** Veilleur (supervision sans LLM) : actif par défaut si l'équipe a un chef ; 0 = pas de battement. */
interface Veille { actif?: boolean; inactivite_min?: number; relance_min?: number; battement_min?: number; fige_min?: number; equipe_figee_min?: number; alerte_fait?: boolean; sitrep_min?: number; nuit?: { debut?: string; fin?: string; facteur?: number; push?: 'critique' | 'tout' | 'aucun' } | boolean | null }
interface DefEquipe { equipe: string; dossier: string; sessions: DefSession[]; veille?: Veille | null; superviseur?: string | null; auto_renouvellement?: Renouvellement | null }

const [fichier, action = 'etat', ...reste] = process.argv.slice(2);
if (!fichier || !fs.existsSync(fichier)) { console.error('usage : npm run studio -- <equipe.json> lancer|raz-budgets|renouveler <nom>|systeme <nom> "<texte>"|pause|reprendre|arreter|etat [--seulement a,b]'); process.exit(1); }
const def: DefEquipe = JSON.parse(fs.readFileSync(fichier, 'utf8'));
const i = reste.indexOf('--seulement');
// `renouveler <nom>` : le nom suit l'action.
const seulement = action === 'renouveler' || action === 'systeme' ? new Set([reste[0]]) : i >= 0 ? new Set(reste[i + 1].split(',')) : null;
if (action === 'renouveler' && (!reste[0] || reste[0].startsWith('--'))) { console.error('usage : npm run studio -- <equipe.json> renouveler <nom>'); process.exit(1); }
const cibles = def.sessions.filter((s) => !seulement || seulement.has(s.nom));

function mission(s: DefSession): string {
  const f = path.resolve(def.dossier, s.mission);
  return fs.existsSync(f) && fs.statSync(f).isFile() ? fs.readFileSync(f, 'utf8') : s.mission;
}

/** Politique du fichier, avec les objectifs déjà cochés en base gardés cochés (le fichier ne décoche jamais ce qui est fait). */
function garderFaits(p: Renouvellement | null | undefined, avant: any): Renouvellement | null | undefined {
  if (!p) return p;
  const faits = new Set<string>((avant?.objectifs ?? []).filter((o: any) => o.fait).map((o: any) => o.id));
  return { ...p, objectifs: p.objectifs?.map((o) => (typeof o === 'string' ? o : { ...o, fait: o.fait === true || (!!o.id && faits.has(o.id)) })) };
}

const api = await ouvrirApi();
try {
  // Réglages d'équipe du veilleur (superviseur, veille) : appliqués par « lancer » s'ils figurent dans le fichier.
  if (action === 'lancer' && (def.veille !== undefined || def.superviseur !== undefined)) {
    const v = await api.appel('PUT', `/api/staff/equipes/${encodeURIComponent(def.equipe)}/veille`, { ...(def.veille !== undefined ? { veille: def.veille } : {}), ...(def.superviseur !== undefined ? { superviseur: def.superviseur } : {}) });
    console.log(`équipe ${def.equipe} : veille → ${v.statut} ${v.statut === 200 ? JSON.stringify(v.donnees.veille) + (v.donnees.superviseur ? ` (superviseur ${v.donnees.superviseur})` : '') : v.donnees?.error ?? ''}`);
  }
  if (action === 'lancer' && def.auto_renouvellement !== undefined) {
    // Les objectifs déjà cochés (API, interface) le restent : le fichier ne décoche pas ce qui est fait.
    const avant = (await api.appel('GET', `/api/staff/equipes/${encodeURIComponent(def.equipe)}/renouvellement`)).donnees?.auto_renouvellement;
    const politique = garderFaits(def.auto_renouvellement, avant);
    const v = await api.appel('PUT', `/api/staff/equipes/${encodeURIComponent(def.equipe)}/renouvellement`, { auto_renouvellement: politique });
    console.log(`équipe ${def.equipe} : renouvellement automatique → ${v.statut} ${v.statut === 200 ? JSON.stringify(v.donnees.auto_renouvellement) : v.donnees?.error ?? ''}`);
  }
  const etat = (await api.appel('GET', '/api/staff/etat')).donnees;
  const existantes = new Map<string, any>(etat.sessions.map((s: any) => [s.nom, s]));
  for (const s of cibles) {
    const ex = existantes.get(s.nom);
    let r: { statut: number; donnees: any } | null = null;
    switch (action) {
      case 'lancer':
        if (ex) {
          // Session existante : jamais recréée ; son budget est aligné sur le fichier d'équipe.
          if (s.reveils && JSON.stringify(ex.reveils ?? []) !== JSON.stringify(s.reveils)) await api.appel('PATCH', `/api/staff/sessions/${ex.id}`, { reveils: s.reveils });
          if (s.nuit !== undefined && JSON.stringify(ex.nuit ?? null) !== JSON.stringify(s.nuit)) await api.appel('PATCH', `/api/staff/sessions/${ex.id}`, { nuit: s.nuit });
          if (s.veille !== undefined && JSON.stringify(ex.veille ?? null) !== JSON.stringify(s.veille)) await api.appel('PATCH', `/api/staff/sessions/${ex.id}`, { veille: s.veille });
          for (const k of ['parent', 'rang', 'auto_renouvellement'] as const) {
            // Objectifs de la session déjà cochés (API) : le fichier ne les décoche pas (comme pour l'équipe).
            const voulu = k === 'auto_renouvellement' ? garderFaits(s.auto_renouvellement, ex.auto_renouvellement) : s[k];
            if (voulu !== undefined && JSON.stringify(ex[k] ?? null) !== JSON.stringify(voulu)) {
              const m = await api.appel('PATCH', `/api/staff/sessions/${ex.id}`, { [k]: voulu });
              if (m.statut !== 200) console.log(`${s.nom.padEnd(18)} ${k} refusé : ${m.donnees?.error ?? m.statut}`);
            }
          }
          if (s.rotation) {
            const m = await api.appel('PATCH', `/api/staff/sessions/${ex.id}`, { rotation: s.rotation });
            if (m.statut !== 200) console.log(`${s.nom.padEnd(18)} rotation refusée : ${m.donnees?.error ?? m.statut}`);
          }
          if (s.budget_tokens !== undefined && Number(ex.budget_tokens) !== s.budget_tokens) {
            const b = await api.appel('PATCH', `/api/staff/sessions/${ex.id}`, { budget_tokens: s.budget_tokens });
            console.log(`${s.nom.padEnd(18)} budget → ${s.budget_tokens} (${b.statut})`);
          }
          r = ex.vivante ? { statut: 200, donnees: 'déjà vivante' } : await api.appel('POST', `/api/staff/sessions/${ex.id}/demarrer`);
        }
        else r = await api.appel('POST', '/api/staff/sessions', {
          nom: s.nom, profil_id: s.profil_id, equipe: def.equipe, projet: s.projet ?? def.equipe, dossier: s.dossier ?? def.dossier,
          mission: mission(s), budget_tokens: s.budget_tokens, secrets_env: s.secrets_env, env: s.env, suivi: s.suivi, reveils: s.reveils, nuit: s.nuit ?? undefined, veille: s.veille ?? undefined,
          parent: s.parent ?? undefined, rang: s.rang ?? undefined, auto_renouvellement: s.auto_renouvellement ?? undefined, rotation: s.rotation, demarrer: true,
        });
        break;
      case 'renouveler':
        if (!ex) { r = { statut: 404, donnees: 'session inexistante : utilise lancer' }; break; }
        r = await api.appel('POST', `/api/staff/sessions/${ex.id}/renouveler`, { mission: mission(s), suivi: s.suivi, budget_tokens: s.budget_tokens, env: s.env, secrets_env: s.secrets_env });
        if (r.statut === 201) r = { statut: 201, donnees: `renouvelée (ancienne archivée sous ${r.donnees.ancienne}, compteur de budget à 0)` };
        break;
      case 'systeme':
        // npm run studio -- <equipe.json> systeme <nom> "<texte>" : message de service (de=systeme) à une session.
        if (!ex) { r = { statut: 404, donnees: 'session inexistante' }; break; }
        if (!reste[1]) { r = { statut: 400, donnees: 'texte manquant' }; break; }
        r = await api.appel('POST', `/api/staff/sessions/${ex.id}/systeme`, { texte: reste.slice(1).join(' ') });
        if (r.statut === 200) r = { statut: 200, donnees: `message système #${r.donnees.message} envoyé` };
        break;
      case 'raz-budgets': if (ex) r = await api.appel('POST', `/api/staff/sessions/${ex.id}/budget/raz`); break;
      case 'pause': if (ex?.vivante) r = await api.appel('POST', `/api/staff/sessions/${ex.id}/pause`); break;
      case 'reprendre': if (ex && !ex.vivante) r = await api.appel('POST', `/api/staff/sessions/${ex.id}/demarrer`); break;
      case 'arreter': if (ex?.vivante) r = await api.appel('POST', `/api/staff/sessions/${ex.id}/arreter`); break;
      case 'etat': break;
      default: throw new Error(`action inconnue : ${action}`);
    }
    if (r) console.log(`${s.nom.padEnd(18)} ${action} → ${r.statut} ${typeof r.donnees === 'string' ? r.donnees : r.donnees?.etat ?? r.donnees?.error ?? ''}`);
  }
  const apres = (await api.appel('GET', '/api/staff/etat')).donnees;
  console.log('\nsession            état                période / budget       total      contexte  permissions');
  for (const s of apres.sessions.filter((x: any) => cibles.some((c) => c.nom === x.nom))) {
    console.log(`${s.nom.padEnd(18)} ${String(s.etat).padEnd(19)} ${String(s.tokens_eq).padStart(9)} / ${String(s.budget_tokens).padEnd(9)} ${String(s.tokens_total ?? '').padStart(9)} ${String(s.contexte_tokens).padStart(9)}  ${s.permissions_en_attente}`);
  }
  console.log(`relais : ${apres.relais.join(', ') || 'aucun'}`);
} finally { await api.fermer(); }
