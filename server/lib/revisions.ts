/*
 * @id     cmscore.lib_revisions
 * @do     snapshot
 * @role   orchestration
 * @layer  infra
 * @human  lib serveur — module « revisions ».
 */
import type { Request } from 'express';
import { eq, and, desc, sql } from 'drizzle-orm';
import { db, one } from '../db/client';
import { revisions, pages, posts } from '../db/schema';
import { readFeatureFlags, readSiteSettings } from '../routes/settings';
import type { RevisionEntity } from '../../shared/types';

/** Champs figés dans l'instantané, par type d'entité. */
const SNAPSHOT_FIELDS: Record<RevisionEntity, string[]> = {
  page: ['title', 'slug', 'content', 'excerpt', 'builder_json', 'published'],
  post: ['title', 'slug', 'excerpt', 'content', 'builder_json', 'cover_url', 'category', 'author', 'published', 'featured', 'published_at'],
};

const TABLES = { page: pages, post: posts } as const;

function pick(row: Record<string, unknown>, fields: string[]) {
  const out: Record<string, unknown> = {};
  for (const f of fields) if (f in row) out[f] = row[f];
  return out;
}

/** Lit l'état courant d'une entité, ou null si elle n'existe pas (encore). */
async function currentRow(type: RevisionEntity, id: number): Promise<Record<string, unknown> | null> {
  const table = TABLES[type];
  const row = await one(db.select().from(table).where(eq(table.id, id)));
  return (row as Record<string, unknown>) ?? null;
}

/**
 * Fige l'état AVANT écrasement. À appeler au début d'un handler de mise à jour :
 * l'historique contient donc les versions précédentes, la version courante étant
 * toujours celle de la table principale.
 *
 * Sans effet si le module « revisions » est éteint ou si l'entité n'existe pas.
 */
export async function snapshot(type: RevisionEntity, id: number, req?: Request, note = ''): Promise<void> {
  if (!readFeatureFlags().revisions) return;
  const row = await currentRow(type, id);
  if (!row) return;
  const payload = pick(row, SNAPSHOT_FIELDS[type]);
  const json = JSON.stringify(payload);

  // Rien de neuf à archiver si la dernière révision est identique (double enregistrement).
  const last = await one(db.select({ payload_json: revisions.payload_json }).from(revisions)
    .where(and(eq(revisions.entity_type, type), eq(revisions.entity_id, id)))
    .orderBy(desc(revisions.id)).limit(1));
  if (last?.payload_json === json) return;

  await db.insert(revisions).values({
    entity_type: type,
    entity_id: id,
    title: String(row.title ?? ''),
    payload_json: json,
    author: req?.session?.admin?.username ?? 'système',
    note,
    size: json.length,
  });

  await prune(type, id);
}

/** Applique la rétention : ne garde que les N révisions les plus récentes. */
export async function prune(type: RevisionEntity, id: number): Promise<void> {
  const keep = readSiteSettings().revisionsKeep;
  await db.execute(sql`
    DELETE FROM revisions
     WHERE entity_type = ${type} AND entity_id = ${id}
       AND id NOT IN (
         SELECT id FROM revisions
          WHERE entity_type = ${type} AND entity_id = ${id}
          ORDER BY id DESC LIMIT ${keep}
       )
  `);
}

/** Supprime tout l'historique d'une entité (appelé à sa suppression définitive). */
export async function dropHistory(type: RevisionEntity, id: number): Promise<void> {
  await db.delete(revisions).where(and(eq(revisions.entity_type, type), eq(revisions.entity_id, id)));
}

/** Charge utile restaurable d'une révision, ou null si l'identifiant est inconnu. */
export async function revisionPayload(id: number): Promise<{ type: RevisionEntity; entityId: number; payload: Record<string, unknown> } | null> {
  const row = await one(db.select().from(revisions).where(eq(revisions.id, id)));
  if (!row) return null;
  let payload: Record<string, unknown>;
  try { payload = JSON.parse(row.payload_json); } catch { return null; }
  return { type: row.entity_type as RevisionEntity, entityId: row.entity_id, payload };
}

/**
 * Restaure une révision : l'état courant est d'abord archivé (la restauration est
 * elle-même réversible), puis les champs figés sont réécrits dans la table source.
 * Retourne false si la révision ou l'entité n'existe plus.
 */
export async function restore(revisionId: number, req?: Request): Promise<boolean> {
  const rev = await revisionPayload(revisionId);
  if (!rev) return false;
  const table = TABLES[rev.type];
  if (!await currentRow(rev.type, rev.entityId)) return false;

  await snapshot(rev.type, rev.entityId, req, 'avant restauration');
  await db.update(table)
    .set({ ...(rev.payload as any), updated_at: sql`(now() AT TIME ZONE 'utc')::text` })
    .where(eq(table.id, rev.entityId));
  return true;
}
