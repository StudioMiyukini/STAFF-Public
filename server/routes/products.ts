/*
 * @id     cmscore.routes_products
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « products ».
 */
import { Router } from 'express';
import { z } from 'zod';
import { desc, eq, sql } from 'drizzle-orm';
import { db, one } from '../db/client';
import { products } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { slugify } from '../lib/utils';

const router = Router();

const productInput = z.object({
  name: z.string().min(1),
  slug: z.string().optional(),
  description: z.string().optional().default(''),
  short_description: z.string().optional().default(''),
  price_cents: z.coerce.number().int().min(0).default(0),
  sale_price_cents: z.coerce.number().int().min(0).default(0),
  compare_at_price_cents: z.coerce.number().int().min(0).default(0),
  stock: z.coerce.number().int().min(0).default(0),
  image_url: z.string().optional().default(''),
  sku: z.string().optional().default(''),
  category: z.string().optional().default(''),
  featured: z.coerce.number().int().min(0).max(1).default(0),
  manage_stock: z.coerce.number().int().min(0).max(1).default(1),
  published: z.coerce.number().int().min(0).max(1).default(1),
  variants_json: z.string().optional().default('[]'),
});

router.get('/api/admin/products', requireAuth, async (_req, res) => {
  res.json(await db.select().from(products).orderBy(desc(products.featured), desc(products.id)));
});

router.get('/api/admin/products/:id', requireAuth, async (req, res) => {
  const product = await one(db.select().from(products).where(eq(products.id, Number(req.params.id))));
  if (!product) { res.status(404).json({ error: 'Not found' }); return; }
  res.json(product);
});

router.post('/api/admin/products', requirePermission('commerce.manage'), async (req, res) => {
  const parsed = productInput.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  const data = parsed.data;
  const slug = slugify(data.slug || data.name);
  try {
    const result = await one(db.insert(products).values({ ...data, slug }).returning());
    res.status(201).json(result);
  } catch (e: any) {
    res.status(409).json({ error: 'Slug déjà utilisé', detail: e.message });
  }
});

router.put('/api/admin/products/:id', requirePermission('commerce.manage'), async (req, res) => {
  const parsed = productInput.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  const data = parsed.data;
  const slug = slugify(data.slug || data.name);
  const updated = await one(db.update(products).set({ ...data, slug, updated_at: sql`(now() AT TIME ZONE 'utc')::text` }).where(eq(products.id, Number(req.params.id))).returning());
  if (!updated) { res.status(404).json({ error: 'Not found' }); return; }
  res.json(updated);
});

router.delete('/api/admin/products/:id', requirePermission('commerce.manage'), async (req, res) => {
  await db.delete(products).where(eq(products.id, Number(req.params.id)));
  res.json({ ok: true });
});

export default router;
