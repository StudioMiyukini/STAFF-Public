/*
 * @id     cmscore.routes_menus
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « menus ».
 */
import { Router } from 'express';
import { z } from 'zod';
import { asc, eq } from 'drizzle-orm';
import { db, one } from '../db/client';
import { menu_items } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';

const router = Router();

const menuInput = z.object({
  label: z.string().min(1),
  url: z.string().min(1),
  sort_order: z.coerce.number().int().default(0),
});

router.get('/api/admin/menus', requireAuth, async (_req, res) => {
  res.json(await db.select().from(menu_items).orderBy(asc(menu_items.sort_order), asc(menu_items.id)));
});

router.get('/api/admin/menus/:id', requireAuth, async (req, res) => {
  const item = await one(db.select().from(menu_items).where(eq(menu_items.id, Number(req.params.id))));
  if (!item) { res.status(404).json({ error: 'Not found' }); return; }
  res.json(item);
});

router.post('/api/admin/menus', requirePermission('content.write'), async (req, res) => {
  const parsed = menuInput.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  const item = await one(db.insert(menu_items).values(parsed.data).returning());
  res.status(201).json(item);
});

router.put('/api/admin/menus/:id', requirePermission('content.write'), async (req, res) => {
  const parsed = menuInput.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  const updated = await one(db.update(menu_items).set(parsed.data).where(eq(menu_items.id, Number(req.params.id))).returning());
  if (!updated) { res.status(404).json({ error: 'Not found' }); return; }
  res.json(updated);
});

router.delete('/api/admin/menus/:id', requirePermission('content.delete'), async (req, res) => {
  await db.delete(menu_items).where(eq(menu_items.id, Number(req.params.id)));
  res.json({ ok: true });
});

export default router;
