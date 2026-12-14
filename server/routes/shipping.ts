/*
 * @id     cmscore.routes_shipping
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « shipping ».
 */
import { Router } from 'express';
import { z } from 'zod';
import { asc, eq, sql } from 'drizzle-orm';
import { db, one } from '../db/client';
import { shipping_methods } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';

const router = Router();

const shippingInput = z.object({
  name: z.string().min(1),
  description: z.string().optional().default(''),
  price_cents: z.coerce.number().int().min(0).default(0),
  free_from_cents: z.coerce.number().int().min(0).default(0),
  active: z.coerce.number().int().min(0).max(1).default(1),
  sort_order: z.coerce.number().int().default(0),
});

router.get('/api/admin/shipping-methods', requireAuth, async (_req, res) => {
  res.json(await db.select().from(shipping_methods).orderBy(asc(shipping_methods.sort_order), asc(shipping_methods.id)));
});

router.get('/api/admin/shipping-methods/:id', requireAuth, async (req, res) => {
  const m = await one(db.select().from(shipping_methods).where(eq(shipping_methods.id, Number(req.params.id))));
  if (!m) { res.status(404).json({ error: 'Not found' }); return; }
  res.json(m);
});

router.post('/api/admin/shipping-methods', requirePermission('commerce.manage'), async (req, res) => {
  const parsed = shippingInput.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  const result = await one(db.insert(shipping_methods).values(parsed.data).returning());
  res.status(201).json(result);
});

router.put('/api/admin/shipping-methods/:id', requirePermission('commerce.manage'), async (req, res) => {
  const parsed = shippingInput.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  const updated = await one(db.update(shipping_methods).set({ ...parsed.data, updated_at: sql`(now() AT TIME ZONE 'utc')::text` }).where(eq(shipping_methods.id, Number(req.params.id))).returning());
  if (!updated) { res.status(404).json({ error: 'Not found' }); return; }
  res.json(updated);
});

router.delete('/api/admin/shipping-methods/:id', requirePermission('commerce.manage'), async (req, res) => {
  await db.delete(shipping_methods).where(eq(shipping_methods.id, Number(req.params.id)));
  res.json({ ok: true });
});

export default router;
