/*
 * @id     cmscore.routes_content
 * @do     gerer_types_contenu
 * @role   orchestration
 * @layer  infra
 * @human  Types de contenu personnalisés (CPT) et leurs champs (ACF-like) : définir des types avec des champs typés, saisir des entrées, et les exposer publiquement.
 */
import { Router } from 'express';
import { z } from 'zod';
import { eq, and, desc, sql } from 'drizzle-orm';
import { db, one } from '../db/client';
import { content_types, content_entries } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';

const router = Router();
const NOW = sql`(now() AT TIME ZONE 'utc')::text`;
const slugify = (s: string) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') || 'item';

const fieldSchema = z.object({
  key: z.string().min(1).max(60),
  label: z.string().min(1).max(120),
  type: z.enum(['text', 'textarea', 'number', 'boolean', 'date', 'url', 'select', 'image']),
  required: z.boolean().optional(),
  options: z.array(z.string()).optional(),
});
const typeSchema = z.object({ name: z.string().min(1).max(80), slug: z.string().max(80).optional(), icon: z.string().max(16).optional(), fields: z.array(fieldSchema).max(50).default([]) });
const entrySchema = z.object({ type_id: z.number().int().positive(), title: z.string().max(200).default(''), slug: z.string().max(200).optional(), data: z.record(z.any()).default({}), published: z.union([z.boolean(), z.number()]).optional() });
const pubFlag = (v: unknown) => (v === false || v === 0 ? 0 : 1);

// ===== Types de contenu =====
router.get('/api/admin/content-types', requireAuth, async (_req, res) => {
  const rows = await db.select().from(content_types).orderBy(content_types.name);
  res.json(rows.map(r => ({ ...r, fields: JSON.parse(r.fields || '[]') })));
});
router.post('/api/admin/content-types', requirePermission('content.write'), async (req, res) => {
  const p = typeSchema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: 'Champs invalides' }); return; }
  const row = await one(db.insert(content_types).values({ name: p.data.name, slug: slugify(p.data.slug || p.data.name), icon: p.data.icon || '', fields: JSON.stringify(p.data.fields) }).returning());
  res.json({ ...row, fields: p.data.fields });
});
router.put('/api/admin/content-types/:id', requirePermission('content.write'), async (req, res) => {
  const p = typeSchema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: 'Champs invalides' }); return; }
  const row = await one(db.update(content_types).set({ name: p.data.name, icon: p.data.icon || '', fields: JSON.stringify(p.data.fields) }).where(eq(content_types.id, Number(req.params.id))).returning());
  res.json(row ? { ...row, fields: p.data.fields } : null);
});
router.delete('/api/admin/content-types/:id', requirePermission('content.delete'), async (req, res) => {
  const id = Number(req.params.id);
  await db.delete(content_entries).where(eq(content_entries.type_id, id));
  await db.delete(content_types).where(eq(content_types.id, id));
  res.json({ ok: true });
});

// ===== Entrées =====
router.get('/api/admin/content-types/:id/entries', requireAuth, async (req, res) => {
  const rows = await db.select().from(content_entries).where(eq(content_entries.type_id, Number(req.params.id))).orderBy(desc(content_entries.id));
  res.json(rows.map(r => ({ ...r, data: JSON.parse(r.data || '{}') })));
});
router.post('/api/admin/content-entries', requirePermission('content.write'), async (req, res) => {
  const p = entrySchema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: 'Champs invalides' }); return; }
  const row = await one(db.insert(content_entries).values({ type_id: p.data.type_id, title: p.data.title || '', slug: slugify(p.data.slug || p.data.title || 'entree'), data: JSON.stringify(p.data.data), published: pubFlag(p.data.published) }).returning());
  res.json(row ? { ...row, data: p.data.data } : null);
});
router.put('/api/admin/content-entries/:id', requirePermission('content.write'), async (req, res) => {
  const p = entrySchema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: 'Champs invalides' }); return; }
  const row = await one(db.update(content_entries).set({ title: p.data.title || '', data: JSON.stringify(p.data.data), published: pubFlag(p.data.published), updated_at: NOW }).where(eq(content_entries.id, Number(req.params.id))).returning());
  res.json(row ? { ...row, data: p.data.data } : null);
});
router.delete('/api/admin/content-entries/:id', requirePermission('content.delete'), async (req, res) => {
  await db.delete(content_entries).where(eq(content_entries.id, Number(req.params.id)));
  res.json({ ok: true });
});

// ===== Public : entrées publiées d'un type par slug =====
router.get('/api/public/content/:slug', async (req, res) => {
  const t = await one(db.select().from(content_types).where(eq(content_types.slug, req.params.slug)));
  if (!t) { res.status(404).json({ error: 'Type introuvable' }); return; }
  const rows = await db.select().from(content_entries).where(and(eq(content_entries.type_id, t.id), eq(content_entries.published, 1))).orderBy(desc(content_entries.id));
  res.json({
    type: { name: t.name, slug: t.slug, fields: JSON.parse(t.fields || '[]') },
    entries: rows.map(r => ({ id: r.id, title: r.title, slug: r.slug, data: JSON.parse(r.data || '{}') })),
  });
});

export default router;
