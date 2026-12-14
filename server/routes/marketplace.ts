/*
 * @id     cmscore.routes_marketplace
 * @do     gerer_marketplace
 * @role   orchestration
 * @layer  infra
 * @human  Marketplace multi-vendeurs : gestion des vendeurs (fiche, commission), affectation des produits à un vendeur, vitrines publiques et annuaire.
 */
import { Router } from 'express';
import { z } from 'zod';
import { eq, and, desc, sql } from 'drizzle-orm';
import { db, one } from '../db/client';
import { vendors, products } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';

const router = Router();
const slugify = (s: string) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'vendeur';

const vendorSchema = z.object({
  name: z.string().min(1).max(120),
  slug: z.string().max(120).optional(),
  bio: z.string().max(4000).optional(),
  logo_url: z.string().max(500).optional(),
  email: z.string().max(200).optional(),
  commission_rate: z.number().int().min(0).max(100).optional(),
  active: z.union([z.boolean(), z.number()]).optional(),
});
const norm = (d: z.infer<typeof vendorSchema>) => ({
  name: d.name, bio: d.bio || '', logo_url: d.logo_url || '', email: d.email || '',
  commission_rate: d.commission_rate ?? 15, active: d.active === false || d.active === 0 ? 0 : 1,
});

// ===== Admin : vendeurs =====
router.get('/api/admin/vendors', requireAuth, async (_req, res) => {
  const rows = await db.select().from(vendors).orderBy(vendors.name);
  const counts = await db.select({ vendor_id: products.vendor_id, n: sql<number>`count(*)::int` }).from(products).groupBy(products.vendor_id);
  const byId = new Map(counts.map(c => [c.vendor_id, c.n]));
  res.json(rows.map(v => ({ ...v, product_count: byId.get(v.id) || 0 })));
});
router.post('/api/admin/vendors', requirePermission('commerce.manage'), async (req, res) => {
  const p = vendorSchema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: 'Champs invalides' }); return; }
  const row = await one(db.insert(vendors).values({ ...norm(p.data), slug: slugify(p.data.slug || p.data.name) }).returning());
  res.json(row);
});
router.put('/api/admin/vendors/:id', requirePermission('commerce.manage'), async (req, res) => {
  const p = vendorSchema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: 'Champs invalides' }); return; }
  const row = await one(db.update(vendors).set(norm(p.data)).where(eq(vendors.id, Number(req.params.id))).returning());
  res.json(row);
});
router.delete('/api/admin/vendors/:id', requirePermission('commerce.manage'), async (req, res) => {
  const id = Number(req.params.id);
  await db.update(products).set({ vendor_id: 0 }).where(eq(products.vendor_id, id)); // détache les produits
  await db.delete(vendors).where(eq(vendors.id, id));
  res.json({ ok: true });
});

/** Affecte (ou détache avec 0) un produit à un vendeur. */
router.patch('/api/admin/products/:id/vendor', requirePermission('commerce.manage'), async (req, res) => {
  const vendor_id = Number(req.body?.vendor_id) || 0;
  await db.update(products).set({ vendor_id }).where(eq(products.id, Number(req.params.id)));
  res.json({ ok: true });
});

/** Rapport vendeur : catalogue et estimation de commission sur la valeur du catalogue. */
router.get('/api/admin/vendors/:id/report', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  const v = await one(db.select().from(vendors).where(eq(vendors.id, id)));
  if (!v) { res.status(404).json({ error: 'Vendeur introuvable' }); return; }
  const rows = await db.select({ price: products.price_cents, sale: products.sale_price_cents, published: products.published }).from(products).where(eq(products.vendor_id, id));
  const catalogCents = rows.reduce((s, r) => s + (r.sale > 0 ? r.sale : r.price), 0);
  res.json({
    vendor: v.name, products: rows.length, published: rows.filter(r => r.published === 1).length,
    catalog_cents: catalogCents, commission_rate: v.commission_rate,
    estimated_commission_cents: Math.round(catalogCents * v.commission_rate / 100),
  });
});

// ===== Public : annuaire + vitrine =====
router.get('/api/public/vendors', async (_req, res) => {
  const rows = await db.select().from(vendors).where(eq(vendors.active, 1)).orderBy(vendors.name);
  const counts = await db.select({ vendor_id: products.vendor_id, n: sql<number>`count(*)::int` }).from(products).where(eq(products.published, 1)).groupBy(products.vendor_id);
  const byId = new Map(counts.map(c => [c.vendor_id, c.n]));
  res.json(rows.map(v => ({ id: v.id, name: v.name, slug: v.slug, bio: v.bio, logo_url: v.logo_url, product_count: byId.get(v.id) || 0 })));
});
router.get('/api/public/vendors/:slug', async (req, res) => {
  const v = await one(db.select().from(vendors).where(and(eq(vendors.slug, req.params.slug), eq(vendors.active, 1))));
  if (!v) { res.status(404).json({ error: 'Vitrine introuvable' }); return; }
  const items = await db.select({ id: products.id, name: products.name, slug: products.slug, price_cents: products.price_cents, sale_price_cents: products.sale_price_cents, image_url: products.image_url })
    .from(products).where(and(eq(products.vendor_id, v.id), eq(products.published, 1))).orderBy(desc(products.featured), desc(products.id));
  res.json({ vendor: { name: v.name, slug: v.slug, bio: v.bio, logo_url: v.logo_url }, products: items });
});

export default router;
