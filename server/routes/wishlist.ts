/*
 * @id     cmscore.routes_wishlist
 * @do     gerer_liste_souhaits
 * @role   orchestration
 * @layer  infra
 * @human  Liste de souhaits du client connecté : lister, ajouter et retirer des produits (favoris).
 */
import { Router } from 'express';
import { z } from 'zod';
import { eq, and, desc } from 'drizzle-orm';
import { db } from '../db/client';
import { wishlist, products } from '../db/schema';
import { requireCustomerAuth } from '../lib/auth';

const router = Router();

/** Produits en favori du client (jointure, produits publiés uniquement). */
router.get('/api/wishlist', requireCustomerAuth, async (req, res) => {
  const cid = req.session.customer!.id;
  const rows = await db.select({
    id: products.id, name: products.name, slug: products.slug,
    price_cents: products.price_cents, sale_price_cents: products.sale_price_cents,
    image_url: products.image_url, added_at: wishlist.created_at,
  }).from(wishlist)
    .innerJoin(products, eq(wishlist.product_id, products.id))
    .where(and(eq(wishlist.customer_id, cid), eq(products.published, 1)))
    .orderBy(desc(wishlist.created_at));
  res.json(rows);
});

const addSchema = z.object({ productId: z.number().int().positive() });
/** Ajoute un produit aux favoris (idempotent). */
router.post('/api/wishlist', requireCustomerAuth, async (req, res) => {
  const parsed = addSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'productId requis' }); return; }
  await db.insert(wishlist).values({ customer_id: req.session.customer!.id, product_id: parsed.data.productId }).onConflictDoNothing();
  res.json({ ok: true });
});

/** Retire un produit des favoris. */
router.delete('/api/wishlist/:productId', requireCustomerAuth, async (req, res) => {
  const pid = Number(req.params.productId);
  if (!Number.isInteger(pid)) { res.status(400).json({ error: 'productId invalide' }); return; }
  await db.delete(wishlist).where(and(eq(wishlist.customer_id, req.session.customer!.id), eq(wishlist.product_id, pid)));
  res.json({ ok: true });
});

export default router;
