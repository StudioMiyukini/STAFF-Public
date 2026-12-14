/*
 * @id     cmscore.routes_coupons
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « coupons ».
 */
import { Router } from 'express';
import { z } from 'zod';
import { desc, eq, sql } from 'drizzle-orm';
import { db, one } from '../db/client';
import { coupons } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';

const router = Router();

const couponInput = z.object({
  code: z.string().min(1).transform(s => s.trim().toUpperCase()),
  label: z.string().optional().default(''),
  discount_type: z.enum(['percent', 'fixed']).default('percent'),
  discount_value: z.coerce.number().int().min(0).default(0),
  min_subtotal_cents: z.coerce.number().int().min(0).default(0),
  active: z.coerce.number().int().min(0).max(1).default(1),
});

router.get('/api/admin/coupons', requireAuth, async (_req, res) => {
  res.json(await db.select().from(coupons).orderBy(desc(coupons.id)));
});

router.get('/api/admin/coupons/:id', requireAuth, async (req, res) => {
  const c = await one(db.select().from(coupons).where(eq(coupons.id, Number(req.params.id))));
  if (!c) { res.status(404).json({ error: 'Not found' }); return; }
  res.json(c);
});

router.post('/api/admin/coupons', requirePermission('commerce.manage'), async (req, res) => {
  const parsed = couponInput.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  try {
    const result = await one(db.insert(coupons).values(parsed.data).returning());
    res.status(201).json(result);
  } catch (e: any) {
    res.status(409).json({ error: 'Code déjà utilisé', detail: e.message });
  }
});

router.put('/api/admin/coupons/:id', requirePermission('commerce.manage'), async (req, res) => {
  const parsed = couponInput.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  const updated = await one(db.update(coupons).set({ ...parsed.data, updated_at: sql`(now() AT TIME ZONE 'utc')::text` }).where(eq(coupons.id, Number(req.params.id))).returning());
  if (!updated) { res.status(404).json({ error: 'Not found' }); return; }
  res.json(updated);
});

router.delete('/api/admin/coupons/:id', requirePermission('commerce.manage'), async (req, res) => {
  await db.delete(coupons).where(eq(coupons.id, Number(req.params.id)));
  res.json({ ok: true });
});

export default router;
