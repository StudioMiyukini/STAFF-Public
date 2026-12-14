/*
 * @id     staff.interdits
 * @do     gerer_liste_des_refus
 * @role   securite
 * @layer  service
 * @human  Staff : liste des refus explicites de l’opérateur (interdits globaux et par rôle), en base et modifiable dans l'interface ; tout le reste est autorisé d'office.
 */
import { sqlRaw } from '../db/client';
import type { SessionRow } from './db';
import { INTERDITS_DEFAUT, interditsDuRole, type Interdit } from './permissions';

export interface InterditRow extends Interdit { id: number; portee: string; actif: boolean; cree_le: string }

export async function initInterditsDb(): Promise<void> {
  await sqlRaw(`CREATE TABLE IF NOT EXISTS staff_interdits (
    id serial PRIMARY KEY, portee text NOT NULL DEFAULT 'global', outil text NOT NULL, type text NOT NULL, motif text NOT NULL,
    description text NOT NULL DEFAULT '', actif boolean NOT NULL DEFAULT true, cree_le timestamptz NOT NULL DEFAULT now())`);
  // Amorçage unique : seulement si la table n'a jamais rien contenu (les suppressions de l’opérateur sont respectées).
  const n = Number((await sqlRaw('SELECT count(*)::int n FROM staff_interdits')).rows[0].n);
  const deja = (await sqlRaw(`SELECT 1 FROM information_schema.tables WHERE table_name = 'staff_interdits_amorce'`)).rowCount;
  if (!n && !deja) {
    for (const i of INTERDITS_DEFAUT) await sqlRaw('INSERT INTO staff_interdits (portee, outil, type, motif, description) VALUES ($1,$2,$3,$4,$5)', ['global', i.outil, i.type, i.motif, i.description]);
  }
  await sqlRaw('CREATE TABLE IF NOT EXISTS staff_interdits_amorce (fait boolean PRIMARY KEY DEFAULT true)');
  await sqlRaw('INSERT INTO staff_interdits_amorce DEFAULT VALUES ON CONFLICT DO NOTHING');
  cache = null;
}

let cache: InterditRow[] | null = null;
export async function listeInterdits(): Promise<InterditRow[]> {
  if (!cache) cache = (await sqlRaw('SELECT * FROM staff_interdits ORDER BY portee, id')).rows;
  return cache!;
}
export function invaliderInterdits(): void { cache = null; }

/** Interdits applicables à une session : globaux actifs + ceux de son rôle (base) + outils.interdits de son profil figé. */
export async function interditsPour(s: Pick<SessionRow, 'profil_id' | 'profil_json'>): Promise<Interdit[]> {
  const l = (await listeInterdits()).filter((i) => i.actif && (i.portee === 'global' || (s.profil_id && i.portee === s.profil_id)));
  return [...l, ...interditsDuRole((s.profil_json?.outils?.interdits as string[]) || [])];
}

/** Vérifie qu'un motif est utilisable (expression valide, pas vide, pas un « tout »). */
export function validerInterdit(i: Pick<Interdit, 'type' | 'motif'>): string | null {
  if (!i.motif.trim()) return 'motif vide';
  if (i.type === 'regex') {
    try { const re = new RegExp(i.motif, 'i'); if (re.test('') ) return 'cette expression correspond à tout : elle bloquerait chaque action'; }
    catch (e: any) { return `expression invalide : ${e.message}`; }
  } else if (i.motif.trim() === '*') return 'le motif « * » bloquerait tout l’outil : précise-le';
  return null;
}
