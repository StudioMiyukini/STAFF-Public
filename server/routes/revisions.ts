/*
 * @id     cmscore.routes_revisions
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « revisions ».
 */
import { Router } from 'express';
import { eq, and, desc } from 'drizzle-orm';
import { db, one } from '../db/client';
import { revisions } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { parseId, notFound, badRequest } from '../lib/http';
import { requireFeature } from './settings';
import { restore, revisionPayload, dropHistory } from '../lib/revisions';
import type { RevisionEntity } from '../../shared/types';

const router = Router();
const guard = [requireAuth, requireFeature('revisions')] as const;

// Colonnes de listing : on n'expose jamais payload_json en liste (une page peut peser
// plusieurs centaines de kilo-octets en blocs).
const LIST_COLS = {
  id: revisions.id, entity_type: revisions.entity_type, entity_id: revisions.entity_id,
  title: revisions.title, author: revisions.author, note: revisions.note,
  size: revisions.size, created_at: revisions.created_at,
};

function entityType(raw: string): RevisionEntity {
  if (raw !== 'page' && raw !== 'post') throw badRequest('Type de contenu inconnu (attendu : page ou post).');
  return raw;
}

/** Historique d'une page ou d'un article, du plus récent au plus ancien. */
router.get('/api/admin/revisions/:type/:id', ...guard, async (req, res) => {
  const type = entityType(String(req.params.type));
  const id = parseId(String(req.params.id));
  res.json(await db.select(LIST_COLS).from(revisions)
    .where(and(eq(revisions.entity_type, type), eq(revisions.entity_id, id)))
    .orderBy(desc(revisions.id)));
});

/** Contenu complet d'une révision (pour comparaison ou aperçu avant restauration). */
router.get('/api/admin/revisions/:id', ...guard, async (req, res) => {
  const id = parseId(String(req.params.id));
  const row = await one(db.select().from(revisions).where(eq(revisions.id, id)));
  if (!row) throw notFound('Révision introuvable');
  let payload: Record<string, unknown> = {};
  try { payload = JSON.parse(row.payload_json); } catch { /* révision corrompue : charge utile vide */ }
  const { payload_json: _ignored, ...meta } = row;
  res.json({ ...meta, payload });
});

/** Restaure une révision. L'état courant est archivé d'abord : l'opération est réversible. */
router.post('/api/admin/revisions/:id/restore', ...guard, requirePermission('content.write'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const rev = await revisionPayload(id);
  if (!rev) throw notFound('Révision introuvable');
  if (!await restore(id, req)) throw notFound('Le contenu d’origine n’existe plus.');
  res.json({ ok: true, type: rev.type, entityId: rev.entityId });
});

/** Vide l'historique d'un contenu (sans toucher au contenu lui-même). */
router.delete('/api/admin/revisions/:type/:id', ...guard, requirePermission('content.delete'), async (req, res) => {
  const type = entityType(String(req.params.type));
  dropHistory(type, parseId(String(req.params.id)));
  res.json({ ok: true });
});

export default router;
