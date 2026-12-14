/*
 * @id     cmscore.routes_audit
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « audit ».
 */
import { Router } from 'express';
import { desc, like, or, sql } from 'drizzle-orm';
import { db, one } from '../db/client';
import { audit_log } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { requireFeature } from './settings';

const router = Router();
const guard = [requireAuth, requireFeature('audit'), requirePermission('system.manage')] as const;

/** Journal paginé, du plus récent au plus ancien, filtrable par acteur ou entité. */
router.get('/api/admin/audit', ...guard, async (req, res) => {
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 100));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const q = String(req.query.q || '').trim();

  const where = q ? or(like(audit_log.actor, `%${q}%`), like(audit_log.entity, `%${q}%`), like(audit_log.action, `%${q}%`)) : undefined;
  const rows = await db.select().from(audit_log).where(where).orderBy(desc(audit_log.id)).limit(limit).offset(offset);
  const total = (await one(db.select({ n: sql<number>`COUNT(*)` }).from(audit_log).where(where)))?.n ?? 0;

  res.json({ rows, total, limit, offset });
});

/** Purge complète — réservée aux comptes pouvant gérer le système. */
router.delete('/api/admin/audit', ...guard, async (_req, res) => {
  await db.delete(audit_log);
  res.json({ ok: true });
});

export default router;
