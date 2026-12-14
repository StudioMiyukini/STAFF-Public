/*
 * @id     cmscore.routes_workflow
 * @do     gerer_validation_editoriale
 * @role   orchestration
 * @layer  infra
 * @human  Workflow de validation éditoriale : file de relecture (pages + articles) et transitions brouillon → relecture → approuvé → publié, avec approbation réservée aux rôles seniors.
 */
import { Router } from 'express';
import { z } from 'zod';
import { eq, sql } from 'drizzle-orm';
import { db, one } from '../db/client';
import { pages, posts } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { effectiveRole, requirePermission } from '../lib/permissions';

const router = Router();
const NOW = sql`(now() AT TIME ZONE 'utc')::text`;
const APPROVERS = new Set(['owner', 'admin', 'editor']);
const canApprove = (req: Parameters<typeof effectiveRole>[0]) => APPROVERS.has(String(effectiveRole(req)));

/** File de travail éditoriale : pages et articles avec leur statut de workflow. */
router.get('/api/admin/workflow', requireAuth, async (_req, res) => {
  const [pg, ps] = await Promise.all([
    db.select({ id: pages.id, title: pages.title, slug: pages.slug, published: pages.published, workflow_status: pages.workflow_status, updated_at: pages.updated_at }).from(pages).where(eq(pages.deleted_at, '')),
    db.select({ id: posts.id, title: posts.title, slug: posts.slug, published: posts.published, workflow_status: posts.workflow_status, updated_at: posts.updated_at }).from(posts).where(eq(posts.deleted_at, '')),
  ]);
  res.json([
    ...pg.map(r => ({ ...r, kind: 'page' as const })),
    ...ps.map(r => ({ ...r, kind: 'post' as const })),
  ]);
});

const schema = z.object({ kind: z.enum(['page', 'post']), id: z.number().int().positive(), action: z.enum(['submit', 'approve', 'reject', 'publish', 'unpublish']) });
/** Fait avancer un contenu dans le workflow ; approuver/publier exige un rôle senior. */
router.post('/api/admin/workflow/transition', requirePermission('content.write'), async (req, res) => {
  const p = schema.safeParse(req.body);
  if (!p.success) { res.status(400).json({ error: 'Requête invalide' }); return; }
  const { kind, id, action } = p.data;
  if ((action === 'approve' || action === 'publish' || action === 'unpublish') && !canApprove(req)) {
    res.status(403).json({ error: 'Votre rôle ne permet pas cette action.' }); return;
  }
  const set: Record<string, unknown> = { updated_at: NOW };
  if (action === 'submit') set.workflow_status = 'review';
  else if (action === 'approve') set.workflow_status = 'approved';
  else if (action === 'reject') set.workflow_status = 'draft';
  else if (action === 'publish') { set.workflow_status = 'published'; set.published = 1; }
  else if (action === 'unpublish') { set.published = 0; set.workflow_status = 'draft'; }

  const row = kind === 'page'
    ? await one(db.update(pages).set(set).where(eq(pages.id, id)).returning())
    : await one(db.update(posts).set(set).where(eq(posts.id, id)).returning());
  if (!row) { res.status(404).json({ error: 'Contenu introuvable' }); return; }
  res.json({ ok: true });
});

export default router;
