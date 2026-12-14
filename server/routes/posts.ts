/*
 * @id     cmscore.routes_posts
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « posts ».
 */
import { Router } from 'express';
import { z } from 'zod';
import { eq, and, ne, desc, sql } from 'drizzle-orm';
import { db, one } from '../db/client';
import { posts, comments } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { snapshot, dropHistory } from '../lib/revisions';
import { requireFeature } from './settings';
import { parseBody, parseId, notFound, conflict } from '../lib/http';
import { publiclyVisible, notTrashed, trashed, nowText } from '../lib/visibility';
import { slugify } from '../lib/utils';

const router = Router();

const postInput = z.object({
  title: z.string().min(1),
  slug: z.string().optional(),
  excerpt: z.string().optional().default(''),
  content: z.string().optional().default(''),
  builder_json: z.string().optional().default(''),
  cover_url: z.string().optional().default(''),
  category: z.string().optional().default(''),
  author: z.string().optional().default(''),
  published: z.coerce.number().int().min(0).max(1).default(1),
  featured: z.coerce.number().int().min(0).max(1).default(0),
  published_at: z.string().optional().default(''),
  // Publication programmée : vide = immédiat. Distinct de published_at, qui n'est
  // que la date affichée sur l'article.
  publish_at: z.string().max(40).optional().default(''),
  seo_title: z.string().max(200).optional().default(''),
  seo_description: z.string().max(400).optional().default(''),
  seo_image: z.string().max(500).optional().default(''),
  seo_noindex: z.coerce.number().int().min(0).max(1).default(0),
});

// ===== Admin =====
router.get('/api/admin/posts', requireAuth, async (req, res) => {
  const inTrash = String(req.query.trash || '') === '1';
  res.json(await db.select({
    id: posts.id, title: posts.title, slug: posts.slug, category: posts.category,
    published: posts.published, featured: posts.featured, published_at: posts.published_at,
    publish_at: posts.publish_at, deleted_at: posts.deleted_at,
  })
    .from(posts)
    .where(inTrash ? trashed(posts) : notTrashed(posts))
    .orderBy(desc(posts.published_at), desc(posts.id)));
});

router.get('/api/admin/posts/:id', requireAuth, async (req, res) => {
  const p = await one(db.select().from(posts).where(eq(posts.id, parseId(String(req.params.id)))));
  if (!p) throw notFound('Article introuvable');
  res.json(p);
});

router.post('/api/admin/posts', requirePermission('content.write'), async (req, res) => {
  const data = parseBody(postInput, req.body);
  const slug = slugify(data.slug || data.title);
  const published_at = data.published_at || new Date().toISOString().slice(0, 10);
  try { res.status(201).json(await one(db.insert(posts).values({ ...data, slug, published_at }).returning())); }
  catch { throw conflict('Slug déjà utilisé'); }
});

router.put('/api/admin/posts/:id', requirePermission('content.write'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const data = parseBody(postInput, req.body);
  const slug = slugify(data.slug || data.title);
  await snapshot('post', id, req); // archive l'état précédent avant écrasement
  const published_at = data.published_at || new Date().toISOString().slice(0, 10);
  const updated = await one(db.update(posts).set({ ...data, slug, published_at, updated_at: sql`(now() AT TIME ZONE 'utc')::text` }).where(eq(posts.id, id)).returning());
  if (!updated) throw notFound('Article introuvable');
  res.json(updated);
});

/** Suppression = mise a la CORBEILLE. `?purge=1` supprime definitivement. */
router.delete('/api/admin/posts/:id', requirePermission('content.delete'), async (req, res) => {
  const id = parseId(String(req.params.id));
  if (String(req.query.purge || '') === '1') {
    await db.delete(comments).where(eq(comments.post_id, id));
    await db.delete(posts).where(eq(posts.id, id));
    await dropHistory('post', id);
    res.json({ ok: true, purged: true });
    return;
  }
  const updated = await one(db.update(posts)
    .set({ deleted_at: nowText() })
    .where(and(eq(posts.id, id), notTrashed(posts))).returning());
  if (!updated) throw notFound('Article introuvable');
  res.json({ ok: true, trashed: true });
});

router.post('/api/admin/posts/:id/restore', requirePermission('content.write'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const updated = await one(db.update(posts).set({ deleted_at: '' }).where(eq(posts.id, id)).returning());
  if (!updated) throw notFound('Article introuvable');
  res.json(updated);
});

// ===== Public (blog) =====
const PUBLIC_COLS = { id: posts.id, title: posts.title, slug: posts.slug, excerpt: posts.excerpt, cover_url: posts.cover_url, category: posts.category, author: posts.author, featured: posts.featured, published_at: posts.published_at };

router.get('/api/public/posts', requireFeature('blog'), async (req, res) => {
  const category = String(req.query.category || '').trim();
  const featuredOnly = String(req.query.featured || '') === '1';
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(req.query.limit) || 9));
  const conds = [publiclyVisible(posts)];
  if (category) conds.push(eq(posts.category, category));
  if (featuredOnly) conds.push(eq(posts.featured, 1));
  const where = and(...conds);
  const total = (await one(db.select({ c: sql<number>`COUNT(*)` }).from(posts).where(where)))?.c ?? 0;
  const items = await db.select(PUBLIC_COLS).from(posts).where(where).orderBy(desc(posts.published_at), desc(posts.id)).limit(pageSize).offset((page - 1) * pageSize);
  res.json({ items, total, page, pageSize });
});

router.get('/api/public/posts/categories', requireFeature('blog'), async (_req, res) => {
  const list = await db.select({ category: posts.category }).from(posts).where(publiclyVisible(posts));
  res.json(Array.from(new Set(list.map(p => p.category).filter(Boolean))).sort());
});

router.get('/api/public/posts/:slug/related', requireFeature('blog'), async (req, res) => {
  const cur = await one(db.select().from(posts).where(and(eq(posts.slug, String(req.params.slug)), publiclyVisible(posts))));
  if (!cur) { res.json([]); return; }
  let items = cur.category
    ? await db.select(PUBLIC_COLS).from(posts).where(and(publiclyVisible(posts), eq(posts.category, cur.category), ne(posts.id, cur.id))).orderBy(desc(posts.published_at)).limit(4)
    : [];
  if (items.length < 4) {
    const extra = await db.select(PUBLIC_COLS).from(posts).where(and(publiclyVisible(posts), ne(posts.id, cur.id))).orderBy(desc(posts.published_at)).limit(8);
    for (const p of extra) { if (items.length >= 4) break; if (!items.some(i => i.id === p.id)) items = [...items, p]; }
  }
  res.json(items);
});

router.get('/api/public/posts/:slug', requireFeature('blog'), async (req, res) => {
  // On exclut builder_json (éditeur) : le rendu public utilise `content`.
  const p = await one(db.select({
    id: posts.id, title: posts.title, slug: posts.slug, excerpt: posts.excerpt, content: posts.content,
    cover_url: posts.cover_url, category: posts.category, author: posts.author,
    published: posts.published, featured: posts.featured, published_at: posts.published_at, updated_at: posts.updated_at,
  }).from(posts).where(and(eq(posts.slug, String(req.params.slug)), publiclyVisible(posts))));
  if (!p) throw notFound('Article introuvable');
  res.json(p);
});

export default router;
