/*
 * @id     cmscore.routes_forum
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « forum ».
 */
import { Router } from 'express';
import { z } from 'zod';
import { eq, asc, desc, sql, inArray } from 'drizzle-orm';
import { db, sqlRaw, one } from '../db/client';
import { forum_categories, forum_topics, forum_replies } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { requireFeature } from './settings';
import { parseBody, parseId, notFound, conflict } from '../lib/http';
import { slugify } from '../lib/utils';
import { rateLimit } from '../lib/rate-limit';

const router = Router();
const postLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 10, message: 'Trop de messages. Réessaie dans quelques minutes.' });

// ===== Admin : catégories =====
const catInput = z.object({ name: z.string().min(1), slug: z.string().optional(), description: z.string().optional().default(''), sort_order: z.coerce.number().int().default(0) });

router.get('/api/admin/forum/categories', requireAuth, async (_req, res) => {
  res.json(await db.select().from(forum_categories).orderBy(asc(forum_categories.sort_order), asc(forum_categories.id)));
});
router.post('/api/admin/forum/categories', requirePermission('community.moderate'), async (req, res) => {
  const d = parseBody(catInput, req.body);
  const slug = slugify(d.slug || d.name);
  try { res.status(201).json(await one(db.insert(forum_categories).values({ name: d.name, slug, description: d.description, sort_order: d.sort_order }).returning())); }
  catch { throw conflict('Slug déjà utilisé'); }
});
router.put('/api/admin/forum/categories/:id', requirePermission('community.moderate'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const d = parseBody(catInput, req.body);
  const slug = slugify(d.slug || d.name);
  const rec = await one(db.update(forum_categories).set({ name: d.name, slug, description: d.description, sort_order: d.sort_order }).where(eq(forum_categories.id, id)).returning());
  if (!rec) throw notFound('Catégorie introuvable');
  res.json(rec);
});
router.delete('/api/admin/forum/categories/:id', requirePermission('community.moderate'), async (req, res) => {
  const id = parseId(String(req.params.id));
  // Suppression en cascade sans N+1 : sous-requête sur les topics de la catégorie.
  await db.delete(forum_replies).where(inArray(forum_replies.topic_id, db.select({ id: forum_topics.id }).from(forum_topics).where(eq(forum_topics.category_id, id))));
  await db.delete(forum_topics).where(eq(forum_topics.category_id, id));
  await db.delete(forum_categories).where(eq(forum_categories.id, id));
  res.json({ ok: true });
});

// ===== Admin : modération sujets / réponses =====
router.get('/api/admin/forum/topics', requireAuth, async (_req, res) => {
  res.json(await db.select().from(forum_topics).orderBy(desc(forum_topics.last_activity_at)));
});
const modSchema = z.object({ pinned: z.coerce.number().int().min(0).max(1).optional(), locked: z.coerce.number().int().min(0).max(1).optional() });
router.put('/api/admin/forum/topics/:id', requirePermission('community.moderate'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const d = parseBody(modSchema, req.body);
  const patch: Record<string, unknown> = {};
  if (d.pinned !== undefined) patch.pinned = d.pinned;
  if (d.locked !== undefined) patch.locked = d.locked;
  const rec = await one(db.update(forum_topics).set(patch).where(eq(forum_topics.id, id)).returning());
  if (!rec) throw notFound('Sujet introuvable');
  res.json(rec);
});
router.delete('/api/admin/forum/topics/:id', requirePermission('community.moderate'), async (req, res) => {
  const id = parseId(String(req.params.id));
  await db.delete(forum_replies).where(eq(forum_replies.topic_id, id));
  await db.delete(forum_topics).where(eq(forum_topics.id, id));
  res.json({ ok: true });
});
router.delete('/api/admin/forum/replies/:id', requirePermission('community.moderate'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const rep = await one(db.select().from(forum_replies).where(eq(forum_replies.id, id)));
  await db.delete(forum_replies).where(eq(forum_replies.id, id));
  if (rep) await db.update(forum_topics).set({ reply_count: sql`GREATEST(reply_count - 1, 0)` }).where(eq(forum_topics.id, rep.topic_id));
  res.json({ ok: true });
});

// ===== Public =====
// Vue d'ensemble du forum en UNE seule requete agregee (evite le N+1 categorie par categorie).
// Les compteurs sont castes en int : PostgreSQL renvoie COUNT/SUM en bigint.
const FORUM_OVERVIEW_SQL = `
  SELECT c.id, c.name, c.slug, c.description, c.sort_order,
         COUNT(t.id)::int AS topic_count,
         COALESCE(SUM(t.reply_count), 0)::int AS reply_count,
         COALESCE(MAX(t.last_activity_at), '') AS last_activity_at
  FROM forum_categories c
  LEFT JOIN forum_topics t ON t.category_id = c.id
  GROUP BY c.id
  ORDER BY c.sort_order, c.id
`;
router.get('/api/public/forum', requireFeature('forum'), async (_req, res) => {
  res.json((await sqlRaw(FORUM_OVERVIEW_SQL)).rows);
});
router.get('/api/public/forum/:catSlug', requireFeature('forum'), async (req, res) => {
  const cat = await one(db.select().from(forum_categories).where(eq(forum_categories.slug, String(req.params.catSlug))));
  if (!cat) throw notFound('Catégorie introuvable');
  const topics = await db.select().from(forum_topics).where(eq(forum_topics.category_id, cat.id)).orderBy(desc(forum_topics.pinned), desc(forum_topics.last_activity_at));
  res.json({ category: cat, topics });
});
router.get('/api/public/forum/topics/:slug', requireFeature('forum'), async (req, res) => {
  const topic = await one(db.select().from(forum_topics).where(eq(forum_topics.slug, String(req.params.slug))));
  if (!topic) throw notFound('Sujet introuvable');
  const category = await one(db.select().from(forum_categories).where(eq(forum_categories.id, topic.category_id)));
  const replies = await db.select().from(forum_replies).where(eq(forum_replies.topic_id, topic.id)).orderBy(asc(forum_replies.id));
  res.json({ topic, category, replies });
});

const topicInput = z.object({ title: z.string().min(3).max(200), author: z.string().min(1).max(80), body: z.string().min(1).max(10000) });
router.post('/api/public/forum/:catSlug/topics', requireFeature('forum'), postLimiter, async (req, res) => {
  const cat = await one(db.select().from(forum_categories).where(eq(forum_categories.slug, String(req.params.catSlug))));
  if (!cat) throw notFound('Catégorie introuvable');
  const d = parseBody(topicInput, req.body);
  const base = slugify(d.title) || 'sujet';
  let slug = base, n = 1;
  while (await one(db.select({ id: forum_topics.id }).from(forum_topics).where(eq(forum_topics.slug, slug)))) { n += 1; slug = `${base}-${n}`; }
  const rec = await one(db.insert(forum_topics).values({ category_id: cat.id, title: d.title, slug, author: d.author, body: d.body }).returning());
  res.status(201).json(rec);
});

const replyInput = z.object({ author: z.string().min(1).max(80), body: z.string().min(1).max(10000) });
router.post('/api/public/forum/topics/:slug/replies', requireFeature('forum'), postLimiter, async (req, res) => {
  const topic = await one(db.select().from(forum_topics).where(eq(forum_topics.slug, String(req.params.slug))));
  if (!topic) throw notFound('Sujet introuvable');
  if (topic.locked) throw conflict('Ce sujet est verrouillé');
  const d = parseBody(replyInput, req.body);
  const rec = await one(db.insert(forum_replies).values({ topic_id: topic.id, author: d.author, body: d.body }).returning());
  await db.update(forum_topics).set({ reply_count: sql`reply_count + 1`, last_activity_at: sql`(now() AT TIME ZONE 'utc')::text` }).where(eq(forum_topics.id, topic.id));
  res.status(201).json(rec);
});

export default router;
