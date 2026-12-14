/*
 * @id     staff.roles.db
 * @do     creer_schema_roles
 * @role   persistance
 * @layer  infra
 * @human  Staff : tables staff_profils et staff_profils_versions (DDL idempotent) et amorçage depuis roles/*.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { pool, sqlRaw } from '../db/client';
import { ROOT_DIR } from '../env';
import { validerProfil, type Profil } from '../../shared/roles/profil';

const DDL = `
CREATE TABLE IF NOT EXISTS staff_profils (
  id        text PRIMARY KEY,
  version   integer NOT NULL DEFAULT 1,
  donnees   jsonb NOT NULL,
  archive   boolean NOT NULL DEFAULT false,
  cree_le   timestamptz NOT NULL DEFAULT now(),
  maj_le    timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS staff_profils_versions (
  id         serial PRIMARY KEY,
  profil_id  text NOT NULL REFERENCES staff_profils(id) ON DELETE CASCADE,
  version    integer NOT NULL,
  donnees    jsonb NOT NULL,
  note       text NOT NULL DEFAULT '',
  cree_le    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (profil_id, version)
);
`;

export const DOSSIER_ROLES = path.join(ROOT_DIR, 'roles');

/** Lit roles/*.json (hors fichiers « _ ») ; ignore et signale les fichiers invalides. */
export function lireFichiersRoles(dossier = DOSSIER_ROLES): Profil[] {
  if (!fs.existsSync(dossier)) return [];
  const out: Profil[] = [];
  for (const f of fs.readdirSync(dossier).sort()) {
    if (!f.endsWith('.json') || f.startsWith('_')) continue;
    try {
      const r = validerProfil(JSON.parse(fs.readFileSync(path.join(dossier, f), 'utf8')));
      if (r.ok) out.push(r.profil);
      else console.warn(`[staff/roles] ${f} ignoré : ${r.erreurs.join(' ; ')}`);
    } catch (e) {
      console.warn(`[staff/roles] ${f} illisible : ${(e as Error).message}`);
    }
  }
  return out;
}

/** Crée les tables puis insère les rôles des fichiers absents de la base (jamais d'écrasement). */
export async function initRolesDb(): Promise<void> {
  await sqlRaw(DDL);
  const profils = lireFichiersRoles();
  if (!profils.length) return;
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    for (const p of profils) {
      const ins = await client.query(
        'INSERT INTO staff_profils (id, version, donnees) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING RETURNING id',
        [p.id, p.version, JSON.stringify(p)],
      );
      if (ins.rowCount) {
        await client.query(
          'INSERT INTO staff_profils_versions (profil_id, version, donnees, note) VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING',
          [p.id, p.version, JSON.stringify(p), 'amorçage depuis roles/'],
        );
      }
    }
    await client.query('COMMIT');
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[staff/roles] amorçage impossible :', (e as Error).message);
  } finally {
    client.release();
  }
}
