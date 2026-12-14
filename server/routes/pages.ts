/*
 * @id     cmscore.routes_pages
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « pages ».
 */
import { Router } from 'express';
import { z } from 'zod';
import { eq, desc, and, sql } from 'drizzle-orm';
import { db, one, NOW_TEXT } from '../db/client';
import { pages } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { snapshot, dropHistory } from '../lib/revisions';
import { notTrashed, trashed, nowText } from '../lib/visibility';
import { parseId, notFound, conflict } from '../lib/http';
import { slugify } from '../lib/utils';

const router = Router();

const pageInput = z.object({
  title: z.string().min(1),
  slug: z.string().optional(),
  excerpt: z.string().optional().default(''),
  content: z.string().optional().default(''),
  builder_json: z.string().optional().default(''),
  published: z.coerce.number().int().min(0).max(1).default(1),
  // Publication programmée : vide = immédiat.
  publish_at: z.string().max(40).optional().default(''),
  // Référencement propre à la page.
  seo_title: z.string().max(200).optional().default(''),
  seo_description: z.string().max(400).optional().default(''),
  seo_image: z.string().max(500).optional().default(''),
  seo_noindex: z.coerce.number().int().min(0).max(1).default(0),
});

/** Liste d'administration : la corbeille est exclue par défaut. */
router.get('/api/admin/pages', requireAuth, async (req, res) => {
  const inTrash = String(req.query.trash || '') === '1';
  res.json(await db.select().from(pages)
    .where(inTrash ? trashed(pages) : notTrashed(pages))
    .orderBy(desc(pages.id)));
});

router.get('/api/admin/pages/:id', requireAuth, async (req, res) => {
  const page = await one(db.select().from(pages).where(eq(pages.id, parseId(String(req.params.id)))));
  if (!page) throw notFound('Page introuvable');
  res.json(page);
});

router.post('/api/admin/pages', requirePermission('content.write'), async (req, res) => {
  const data = pageInput.parse(req.body);
  const slug = slugify(data.slug || data.title);
  try {
    res.status(201).json(await one(db.insert(pages).values({ ...data, slug }).returning()));
  } catch {
    throw conflict('Slug déjà utilisé');
  }
});

router.put('/api/admin/pages/:id', requirePermission('content.write'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const data = pageInput.parse(req.body);
  const slug = slugify(data.slug || data.title);
  // Archive l'état précédent AVANT écrasement (sans effet si le module est éteint).
  await snapshot('page', id, req);
  const updated = await one(db.update(pages)
    .set({ ...data, slug, updated_at: sql`${sql.raw(NOW_TEXT)}` })
    .where(eq(pages.id, id)).returning());
  if (!updated) throw notFound('Page introuvable');
  res.json(updated);
});

/**
 * Suppression = mise à la CORBEILLE, réversible.
 * `?purge=1` supprime définitivement (et exige la permission de suppression).
 */
router.delete('/api/admin/pages/:id', requirePermission('content.delete'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const purge = String(req.query.purge || '') === '1';

  if (purge) {
    await db.delete(pages).where(eq(pages.id, id));
    await dropHistory('page', id); // pas d'historique orphelin
    res.json({ ok: true, purged: true });
    return;
  }

  const updated = await one(db.update(pages)
    .set({ deleted_at: nowText() })
    .where(and(eq(pages.id, id), notTrashed(pages))).returning());
  if (!updated) throw notFound('Page introuvable');
  res.json({ ok: true, trashed: true });
});

/** Sortie de corbeille. */
router.post('/api/admin/pages/:id/restore', requirePermission('content.write'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const updated = await one(db.update(pages)
    .set({ deleted_at: '' })
    .where(eq(pages.id, id)).returning());
  if (!updated) throw notFound('Page introuvable');
  res.json(updated);
});

export default router;
