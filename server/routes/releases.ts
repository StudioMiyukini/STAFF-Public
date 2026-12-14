/*
 * @id     cmscore.routes_releases
 * @do     gerer_changelog
 * @role   orchestration
 * @layer  infra
 * @human  Changelog / notes de version : liste publique des versions publiées, et gestion (créer/éditer/supprimer) côté admin.
 */
import { Router } from 'express';
import { z } from 'zod';
import { eq, desc } from 'drizzle-orm';
import { db, one } from '../db/client';
import { releases } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';

const router = Router();

/** Notes de version publiées, de la plus récente à la plus ancienne (public). */
router.get('/api/public/releases', async (_req, res) => {
  res.json(await db.select().from(releases).where(eq(releases.published, 1)).orderBy(desc(releases.released_at)));
});

router.get('/api/admin/releases', requireAuth, async (_req, res) => {
  res.json(await db.select().from(releases).orderBy(desc(releases.released_at)));
});

const schema = z.object({
  version: z.string().max(40).default(''),
  title: z.string().min(1).max(200),
  body: z.string().max(20000).default(''),
  published: z.union([z.boolean(), z.number()]).optional(),
  released_at: z.string().max(40).optional(),
});
const norm = (d: z.infer<typeof schema>) => ({
  version: d.version || '', title: d.title, body: d.body || '',
  published: d.published === false || d.published === 0 ? 0 : 1,
  ...(d.released_at ? { released_at: d.released_at } : {}),
});

router.post('/api/admin/releases', requirePermission('content.write'), async (req, res) => {
  const p = schema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: 'Champs invalides' }); return; }
  const row = await one(db.insert(releases).values(norm(p.data)).returning());
  res.json(row);
});
router.put('/api/admin/releases/:id', requirePermission('content.write'), async (req, res) => {
  const p = schema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: 'Champs invalides' }); return; }
  const row = await one(db.update(releases).set(norm(p.data)).where(eq(releases.id, Number(req.params.id))).returning());
  res.json(row);
});
router.delete('/api/admin/releases/:id', requirePermission('content.delete'), async (req, res) => {
  await db.delete(releases).where(eq(releases.id, Number(req.params.id)));
  res.json({ ok: true });
});
export default router;
