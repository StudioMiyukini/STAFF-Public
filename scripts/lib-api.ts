/*
 * @id     staff.scripts.lib_api
 * @do     appeler_api_exploitation_locale
 * @role   exploitation
 * @layer  outil
 * @human  Staff : accès des scripts d'exploitation à /api/staff par la boucle locale, avec le jeton de /opt/staff/.secrets/staff-ops.token (en-tête x-staff-ops) — ni compte, ni connexion, ni TOTP, ni limiteur.
 */
import fs from 'node:fs';

const FICHIER = process.env.STAFF_OPS_TOKEN_FILE || '/opt/staff/.secrets/staff-ops.token';

export interface ApiLocale {
  appel<T = any>(methode: string, chemin: string, corps?: unknown): Promise<{ statut: number; donnees: T }>;
  /** Conservé pour compatibilité des scripts : rien à fermer. */
  fermer(): Promise<void>;
}

export async function ouvrirApi(): Promise<ApiLocale> {
  const B = `http://127.0.0.1:${process.env.PORT || 3530}`;
  let jeton: string;
  try { jeton = fs.readFileSync(FICHIER, 'utf8').trim(); }
  catch { throw new Error(`jeton d'exploitation illisible (${FICHIER}) : le hub le crée à son démarrage`); }
  const H = { 'content-type': 'application/json', origin: B, 'x-staff-ops': jeton };
  return {
    async appel(m, p, corps) {
      const r = await fetch(B + p, { method: m, headers: H, body: corps === undefined ? undefined : typeof corps === 'string' ? corps : JSON.stringify(corps) });
      const t = await r.text(); let d: any; try { d = JSON.parse(t); } catch { d = t; }
      return { statut: r.status, donnees: d };
    },
    async fermer() { /* rien : aucune session ouverte */ },
  };
}
