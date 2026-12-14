/*
 * @id     cmscore.routes_public
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « public ».
 */
import { Router } from 'express';
import { z } from 'zod';
import { asc, desc, eq, and, like } from 'drizzle-orm';
import { db, one } from '../db/client';
import { publiclyVisible } from '../lib/visibility';
import { pages, menu_items, products, quote_forms, quote_submissions, posts } from '../db/schema';
import { parseFields, parseBlocks, blocksToFields, computeQuoteTotal } from './_quote-utils';
import { requireFeature } from './settings';
import { rateLimit } from '../lib/rate-limit';
import { readEmailSettings, sendTransactionalEmail, buildKeyValuesEmailHtml } from '../lib/email';

const router = Router();
const quoteLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 15, message: 'Trop d’envois. Réessaie dans quelques minutes.' });

// ===== Menus =====
router.get('/api/public/menus', async (_req, res) => {
  const items = await db.select().from(menu_items).orderBy(asc(menu_items.sort_order), asc(menu_items.id));
  res.json(items);
});

// ===== Pages =====
// Lecture publique : on ne renvoie pas builder_json (données d'éditeur lourdes, inutiles côté public).
const PAGE_PUBLIC_COLS = { id: pages.id, title: pages.title, slug: pages.slug, content: pages.content, excerpt: pages.excerpt, published: pages.published, updated_at: pages.updated_at };
router.get('/api/public/pages/:slug', async (req, res) => {
  const page = await one(db.select(PAGE_PUBLIC_COLS).from(pages).where(and(eq(pages.slug, req.params.slug), publiclyVisible(pages))));
  if (!page) { res.status(404).json({ error: 'Page introuvable' }); return; }
  res.json(page);
});

// ===== Collections de pages (portfolio, réalisations, références…) =====
// Regroupe les pages publiées dont le slug commence par un préfixe, et enrichit
// chacune des métadonnées de carte stockées dans `builder_json.<clé>` (tags,
// année, statut, accent, cover, liens, order). La page reste une page CMS
// ordinaire : la collection n'est qu'une lecture transversale.
//
//   GET /api/public/collections/projet                 → pages « projet-* », méta `builder_json.projet`
//   GET /api/public/collections/projet?meta=portfolio  → idem, méta `builder_json.portfolio`
//
// Le paramètre `meta` sert aux sites dont les métadonnées sont déjà stockées
// sous une autre clé : il évite d'avoir à migrer leur `builder_json`.
// Le tri suit le champ `order` de la méta (les pages sans `order` finissent à la fin).
const COLLECTION_RE = /^[a-z0-9-]{1,40}$/;
router.get('/api/public/collections/:prefix', async (req, res) => {
  const prefix = req.params.prefix;
  const metaKey = typeof req.query.meta === 'string' && req.query.meta ? req.query.meta : prefix;
  if (!COLLECTION_RE.test(prefix) || !COLLECTION_RE.test(metaKey)) {
    res.status(400).json({ error: 'Préfixe de collection invalide' });
    return;
  }
  const rows = await db.select().from(pages)
    .where(and(publiclyVisible(pages), like(pages.slug, `${prefix}-%`)));
  const items = rows.map(p => {
    let meta: Record<string, unknown> = {};
    try {
      const parsed = JSON.parse(p.builder_json || '{}');
      const bag = parsed?.[metaKey];
      if (bag && typeof bag === 'object') meta = bag as Record<string, unknown>;
    } catch { /* builder_json vide ou non-JSON : métadonnées ignorées */ }
    return { title: p.title, slug: p.slug, excerpt: p.excerpt, ...meta };
  });
  items.sort((a, b) => Number((a as { order?: unknown }).order ?? 999) - Number((b as { order?: unknown }).order ?? 999));
  res.json(items);
});

// ===== Products =====
router.get('/api/public/products', requireFeature('shop'), async (req, res) => {
  const category = String(req.query.category || '').trim();
  const where = category
    ? and(eq(products.published, 1), eq(products.category, category))
    : eq(products.published, 1);
  const list = await db.select().from(products).where(where).orderBy(desc(products.featured), desc(products.id));
  res.json(list);
});

router.get('/api/public/products/:slug', requireFeature('shop'), async (req, res) => {
  const product = await one(db.select().from(products).where(and(eq(products.slug, String(req.params.slug)), eq(products.published, 1))));
  if (!product) { res.status(404).json({ error: 'Produit introuvable' }); return; }
  const related = (await db.select().from(products)
    .where(and(eq(products.published, 1)))
    .orderBy(desc(products.featured), desc(products.id))
    .limit(6))
    .filter(p => p.id !== product.id)
    .slice(0, 3);
  res.json({ product, related });
});

router.get('/api/public/categories', requireFeature('shop'), async (_req, res) => {
  const list = await db.select().from(products).where(eq(products.published, 1));
  const cats = Array.from(new Set(list.map(p => p.category).filter(Boolean))).sort();
  res.json(cats);
});

// ===== Quote forms =====
router.get('/api/public/quote-forms/:slug', requireFeature('quotes'), async (req, res) => {
  const form = await one(db.select().from(quote_forms).where(and(eq(quote_forms.slug, String(req.params.slug)), eq(quote_forms.published, 1))));
  if (!form) { res.status(404).json({ error: 'Formulaire introuvable' }); return; }
  const blocks = parseBlocks(form.blocks_json);
  const fields = blocks.length > 0 ? blocksToFields(blocks) : parseFields(form.fields_json);
  res.json({ form, blocks, fields });
});

const submitSchema = z.object({
  customer_name: z.string().min(1),
  customer_email: z.string().email(),
  customer_phone: z.string().optional().default(''),
  customer_company: z.string().optional().default(''),
  notes: z.string().optional().default(''),
  payload: z.record(z.string(), z.any()),
});

router.post('/api/public/quote-forms/:slug/submit', requireFeature('quotes'), quoteLimiter, async (req, res) => {
  const form = await one(db.select().from(quote_forms).where(and(eq(quote_forms.slug, String(req.params.slug)), eq(quote_forms.published, 1))));
  if (!form) { res.status(404).json({ error: 'Formulaire introuvable' }); return; }
  const parsed = submitSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  const blocks = parseBlocks(form.blocks_json);
  const fields = blocks.length > 0 ? blocksToFields(blocks) : parseFields(form.fields_json);
  const missing = fields.filter(f => f.required && !String(parsed.data.payload[f.name] || '').trim()).map(f => f.label);
  if (missing.length) { res.status(400).json({ error: `Champs requis manquants : ${missing.join(', ')}` }); return; }
  const computedTotalCents = blocks.length > 0 ? computeQuoteTotal(blocks, parsed.data.payload) : 0;
  const inserted = await one(db.insert(quote_submissions).values({
    quote_form_id: form.id,
    customer_name: parsed.data.customer_name,
    customer_email: parsed.data.customer_email,
    customer_company: parsed.data.customer_company,
    payload_json: JSON.stringify({ ...parsed.data.payload, customer_phone: parsed.data.customer_phone }),
    notes: parsed.data.notes,
    computed_total_cents: computedTotalCents,
  }).returning());
  if (!inserted) throw new Error('Enregistrement de la demande impossible');
  const emailCfg = readEmailSettings();
  if (emailCfg.notifyOnQuote && emailCfg.notifyTo) {
    const rows = [
      { label: 'Client', value: parsed.data.customer_name },
      { label: 'Email', value: parsed.data.customer_email },
      ...fields.map(f => ({ label: f.label, value: String(parsed.data.payload[f.name] ?? '') })),
    ];
    await sendTransactionalEmail({ to: emailCfg.notifyTo, subject: `Nouvelle demande de devis — ${form.title}`, html: buildKeyValuesEmailHtml(`Nouvelle demande — ${form.title}`, '', rows), eventType: 'quote_submission' });
  }
  res.status(201).json({ ok: true, id: inserted.id, success_message: form.success_message, computed_total_cents: computedTotalCents });
});

// Taxonomies publiques : catégories d'articles avec compte (nuage de tags).
router.get('/api/public/taxonomies', async (_req, res) => {
  const rows = await db.select({ category: posts.category }).from(posts).where(publiclyVisible(posts));
  const counts: Record<string, number> = {};
  for (const r of rows) { const c = (r.category || '').trim(); if (c) counts[c] = (counts[c] || 0) + 1; }
  res.json(Object.entries(counts).map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count));
});

export default router;
