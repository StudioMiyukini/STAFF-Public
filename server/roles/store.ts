/*
 * @id     staff.roles.store
 * @do     gerer_profils_versionnes
 * @role   persistance
 * @layer  infra
 * @human  Staff : lecture, création, modification versionnée (verrou optimiste), historique, retour arrière, import et archivage des rôles.
 */
import { pool, sqlRaw } from '../db/client';
import { conflict, notFound, badRequest } from '../lib/http';
import { validerProfil, champsModifies, estimerTokens, texteConsigne, type Profil } from '../../shared/roles/profil';

export interface ResumeRole {
  id: string; nom: string; description: string; cli: string; modele: string; effort: string;
  version: number; etiquettes: string[]; tokens_consigne: number; budget_session: number; archive: boolean; maj_le: string;
}

function resume(p: Profil, archive: boolean, maj_le: string): ResumeRole {
  return {
    id: p.id, nom: p.nom, description: p.description, cli: p.cli, modele: p.modele, effort: p.effort,
    version: p.version, etiquettes: p.etiquettes, tokens_consigne: estimerTokens(texteConsigne(p.consigne)),
    budget_session: p.budget.tokens_session, archive, maj_le,
  };
}

/** Profil lu en base : complété des valeurs par défaut des champs ajoutés depuis son enregistrement. */
function normaliser(donnees: unknown): Profil {
  const r = validerProfil(donnees);
  return r.ok ? r.profil : (donnees as Profil);
}

function valider(brut: unknown): Profil {
  const r = validerProfil(brut);
  if (!r.ok) throw badRequest('Profil invalide', { erreurs: r.erreurs });
  return r.profil;
}

export async function listerRoles(avecArchives = false): Promise<ResumeRole[]> {
  const r = await sqlRaw(
    `SELECT donnees, archive, maj_le::text AS maj_le FROM staff_profils ${avecArchives ? '' : 'WHERE NOT archive'} ORDER BY id`,
  );
  return r.rows.map(row => resume(normaliser(row.donnees), row.archive, row.maj_le));
}

export async function lireRole(id: string): Promise<{ profil: Profil; archive: boolean }> {
  const r = await sqlRaw('SELECT donnees, archive FROM staff_profils WHERE id = $1', [id]);
  if (!r.rows[0]) throw notFound('Rôle introuvable');
  return { profil: normaliser(r.rows[0].donnees), archive: r.rows[0].archive };
}

export async function creerRole(brut: unknown, note = 'création'): Promise<Profil> {
  const p = valider({ ...(brut as object), version: 1 });
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const ins = await client.query(
      'INSERT INTO staff_profils (id, version, donnees) VALUES ($1, 1, $2) ON CONFLICT (id) DO NOTHING RETURNING id',
      [p.id, JSON.stringify(p)],
    );
    if (!ins.rowCount) throw conflict(`Le rôle « ${p.id} » existe déjà`);
    await client.query('DELETE FROM staff_profils_versions WHERE profil_id = $1', [p.id]);
    await client.query(
      'INSERT INTO staff_profils_versions (profil_id, version, donnees, note) VALUES ($1, 1, $2, $3)',
      [p.id, JSON.stringify(p), note],
    );
    await client.query('COMMIT');
    return p;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

/**
 * Enregistre une nouvelle version. `versionAttendue` = version que l'éditeur avait chargée :
 * si quelqu'un a enregistré entre-temps, 409 (verrou optimiste). Sans changement réel, rien n'est écrit.
 */
export async function modifierRole(id: string, brut: unknown, versionAttendue: number | null, note = ''): Promise<Profil> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const cur = await client.query('SELECT version, donnees FROM staff_profils WHERE id = $1 FOR UPDATE', [id]);
    if (!cur.rows[0]) throw notFound('Rôle introuvable');
    const actuelle: number = cur.rows[0].version;
    if (versionAttendue != null && versionAttendue !== actuelle) {
      throw conflict(`Le rôle a été modifié entre-temps (version ${actuelle}, tu éditais la ${versionAttendue}). Recharge-le.`);
    }
    const p = valider({ ...(brut as object), id, version: actuelle + 1 });
    if (!champsModifies(cur.rows[0].donnees, p as unknown as Record<string, unknown>).length) {
      await client.query('ROLLBACK');
      return cur.rows[0].donnees as Profil;
    }
    await client.query('UPDATE staff_profils SET version = $2, donnees = $3, maj_le = now() WHERE id = $1', [id, p.version, JSON.stringify(p)]);
    await client.query(
      'INSERT INTO staff_profils_versions (profil_id, version, donnees, note) VALUES ($1, $2, $3, $4)',
      [id, p.version, JSON.stringify(p), note.slice(0, 300)],
    );
    await client.query('COMMIT');
    return p;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

export interface EntreeHistorique { version: number; note: string; cree_le: string; champs: string[] }

export async function historiqueRole(id: string): Promise<EntreeHistorique[]> {
  const r = await sqlRaw(
    'SELECT version, note, cree_le::text AS cree_le, donnees FROM staff_profils_versions WHERE profil_id = $1 ORDER BY version',
    [id],
  );
  if (!r.rows.length) throw notFound('Rôle introuvable');
  return r.rows.map((row, i) => ({
    version: row.version, note: row.note, cree_le: row.cree_le,
    champs: i === 0 ? [] : champsModifies(r.rows[i - 1].donnees, row.donnees),
  })).reverse();
}

export async function lireVersion(id: string, version: number): Promise<Profil> {
  const r = await sqlRaw('SELECT donnees FROM staff_profils_versions WHERE profil_id = $1 AND version = $2', [id, version]);
  if (!r.rows[0]) throw notFound('Version introuvable');
  return normaliser(r.rows[0].donnees);
}

/** Retour arrière = nouvelle version dont le contenu est celui de la version choisie (l'historique est conservé). */
export async function restaurerRole(id: string, version: number): Promise<Profil> {
  const ancienne = await lireVersion(id, version);
  return modifierRole(id, ancienne, null, `retour à la version ${version}`);
}

export async function archiverRole(id: string, archive: boolean): Promise<void> {
  const r = await sqlRaw('UPDATE staff_profils SET archive = $2, maj_le = now() WHERE id = $1', [id, archive]);
  if (!r.rowCount) throw notFound('Rôle introuvable');
}

export interface BilanImport { crees: string[]; modifies: string[]; inchanges: string[]; erreurs: string[] }

/** Importe une liste de profils (format roles/*.json) : crée les absents, versionne les modifiés. */
export async function importerRoles(liste: unknown[]): Promise<BilanImport> {
  const bilan: BilanImport = { crees: [], modifies: [], inchanges: [], erreurs: [] };
  for (const brut of liste) {
    const r = validerProfil(brut);
    if (!r.ok) {
      const id = (brut as { id?: unknown })?.id;
      bilan.erreurs.push(`${typeof id === 'string' ? id : '?'} : ${r.erreurs.join(' ; ')}`);
      continue;
    }
    const p = r.profil;
    const existe = await sqlRaw('SELECT version FROM staff_profils WHERE id = $1', [p.id]);
    if (!existe.rows[0]) {
      await creerRole(p, 'import');
      bilan.crees.push(p.id);
      continue;
    }
    const avant = existe.rows[0].version as number;
    const apres = await modifierRole(p.id, p, null, 'import');
    (apres.version === avant ? bilan.inchanges : bilan.modifies).push(p.id);
  }
  return bilan;
}
