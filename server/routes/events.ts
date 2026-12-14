/*
 * @id     cmscore.routes_events
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « events ».
 */
import { Router } from 'express';
import { z } from 'zod';
import { eq, and, asc, desc, sql } from 'drizzle-orm';
import { db, one } from '../db/client';
import { events } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { requireFeature } from './settings';
import { parseBody, parseId, notFound, conflict } from '../lib/http';
import { slugify } from '../lib/utils';

const router = Router();

const eventInput = z.object({
  title: z.string().min(1),
  slug: z.string().optional(),
  description: z.string().optional().default(''),
  location: z.string().optional().default(''),
  start_at: z.string().min(1),
  end_at: z.string().optional().default(''),
  all_day: z.coerce.number().int().min(0).max(1).default(0),
  url: z.string().optional().default(''),
  image_url: z.string().optional().default(''),
  published: z.coerce.number().int().min(0).max(1).default(1),
});

// ===== Admin =====
router.get('/api/admin/events', requireAuth, async (_req, res) => {
  res.json(await db.select().from(events).orderBy(desc(events.start_at)));
});

router.get('/api/admin/events/:id', requireAuth, async (req, res) => {
  const ev = await one(db.select().from(events).where(eq(events.id, parseId(String(req.params.id)))));
  if (!ev) throw notFound('Événement introuvable');
  res.json(ev);
});

router.post('/api/admin/events', requirePermission('content.write'), async (req, res) => {
  const data = parseBody(eventInput, req.body);
  const slug = slugify(data.slug || data.title);
  try { res.status(201).json(await one(db.insert(events).values({ ...data, slug }).returning())); }
  catch { throw conflict('Slug déjà utilisé'); }
});

router.put('/api/admin/events/:id', requirePermission('content.write'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const data = parseBody(eventInput, req.body);
  const slug = slugify(data.slug || data.title);
  const updated = await one(db.update(events).set({ ...data, slug, updated_at: sql`(now() AT TIME ZONE 'utc')::text` }).where(eq(events.id, id)).returning());
  if (!updated) throw notFound('Événement introuvable');
  res.json(updated);
});

router.delete('/api/admin/events/:id', requirePermission('content.delete'), async (req, res) => {
  await db.delete(events).where(eq(events.id, parseId(String(req.params.id))));
  res.json({ ok: true });
});

// ===== Public (agenda) =====
router.get('/api/public/events', requireFeature('events'), async (_req, res) => {
  res.json(await db.select().from(events).where(eq(events.published, 1)).orderBy(asc(events.start_at)));
});

router.get('/api/public/events/:slug', requireFeature('events'), async (req, res) => {
  const ev = await one(db.select().from(events).where(and(eq(events.slug, String(req.params.slug)), eq(events.published, 1))));
  if (!ev) throw notFound('Événement introuvable');
  res.json(ev);
});

export default router;
