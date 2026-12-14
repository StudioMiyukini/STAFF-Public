/*
 * @id     cmscore.routes_comments
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « comments ».
 */
import { Router } from 'express';
import { z } from 'zod';
import { eq, and, asc, desc } from 'drizzle-orm';
import { db, one } from '../db/client';
import { comments, posts } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { requireFeature } from './settings';
import { publiclyVisible } from '../lib/visibility';
import { parseBody, parseId, notFound, asyncHandler } from '../lib/http';
import { readEmailSettings, sendTransactionalEmail, buildKeyValuesEmailHtml } from '../lib/email';
import { rateLimit } from '../lib/rate-limit';

const router = Router();
const commentLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 6, message: 'Trop de commentaires envoyés. Réessaie dans quelques minutes.' });

// ===== Admin (modération) =====
router.get('/api/admin/comments', requireAuth, async (req, res) => {
  const status = String(req.query.status || '').trim();
  const rows = await db.select({
    id: comments.id, post_id: comments.post_id, author: comments.author, email: comments.email,
    body: comments.body, status: comments.status, created_at: comments.created_at,
    post_title: posts.title, post_slug: posts.slug,
  }).from(comments).leftJoin(posts, eq(posts.id, comments.post_id)).orderBy(desc(comments.id));
  res.json(status ? rows.filter(r => r.status === status) : rows);
});

router.post('/api/admin/comments/:id/approve', requirePermission('community.moderate'), async (req, res) => {
  const updated = await one(db.update(comments).set({ status: 'approved' }).where(eq(comments.id, parseId(String(req.params.id)))).returning());
  if (!updated) throw notFound('Commentaire introuvable');
  res.json(updated);
});

router.delete('/api/admin/comments/:id', requirePermission('community.moderate'), async (req, res) => {
  await db.delete(comments).where(eq(comments.id, parseId(String(req.params.id))));
  res.json({ ok: true });
});

// ===== Public =====
/** Article publie correspondant a un slug, ou undefined. */
const postBySlug = (slug: string) =>
  one(db.select().from(posts).where(and(eq(posts.slug, slug), publiclyVisible(posts))));

router.get('/api/public/posts/:slug/comments', requireFeature('blog'), async (req, res) => {
  const post = await postBySlug(String(req.params.slug));
  if (!post) { res.json([]); return; }
  res.json(await db.select({ id: comments.id, parent_id: comments.parent_id, author: comments.author, body: comments.body, created_at: comments.created_at })
    .from(comments).where(and(eq(comments.post_id, post.id), eq(comments.status, 'approved'))).orderBy(asc(comments.id)));
});

const commentInput = z.object({
  author: z.string().min(1).max(120),
  email: z.string().max(200).optional().default(''),
  body: z.string().min(1).max(4000),
  // Réponse à un commentaire : 0 = commentaire racine.
  parent_id: z.coerce.number().int().min(0).optional().default(0),
  website: z.string().optional().default(''), // honeypot : doit rester vide
});

// Profondeur maximale du fil. Au-delà, la réponse est rattachée au commentaire
// racine : un fil infiniment imbriqué devient illisible et coûte une requête par niveau.
const MAX_DEPTH = 3;

/**
 * Valide le parent d'une réponse et renvoie l'identifiant à enregistrer.
 *
 * Deux vérifications indispensables : le parent doit appartenir au MÊME article
 * (sinon on greffe une réponse sur la discussion d'un autre article en forgeant
 * l'identifiant), et il doit être approuvé (sinon on devine l'existence de
 * commentaires en attente de modération).
 */
async function resolveParent(postId: number, parentId: number): Promise<number> {
  if (!parentId) return 0;
  let current = parentId;
  for (let depth = 1; depth <= MAX_DEPTH; depth++) {
    const parent = await one(db.select({ id: comments.id, parent_id: comments.parent_id })
      .from(comments)
      .where(and(eq(comments.id, current), eq(comments.post_id, postId), eq(comments.status, 'approved'))));
    if (!parent) return 0;                 // parent inconnu, d'un autre article, ou non modéré
    if (!parent.parent_id) return parentId; // racine atteinte : la profondeur est acceptable
    current = parent.parent_id;
  }
  return 0; // trop profond : on rattache à la racine du fil
}

router.post('/api/public/posts/:slug/comments', requireFeature('blog'), commentLimiter, asyncHandler(async (req, res) => {
  const post = await postBySlug(String(req.params.slug));
  if (!post) throw notFound('Article introuvable');
  const data = parseBody(commentInput, req.body);
  // Honeypot : un bot remplit le champ caché → on simule un succès sans rien enregistrer.
  if (data.website.trim()) { res.status(201).json({ ok: true, message: 'Merci !' }); return; }
  const parent_id = await resolveParent(post.id, data.parent_id);
  await db.insert(comments).values({ post_id: post.id, parent_id, author: data.author, email: data.email, body: data.body, status: 'pending' });
  const cfg = readEmailSettings();
  if (cfg.notifyTo) {
    await sendTransactionalEmail({
      to: cfg.notifyTo,
      subject: `Nouveau commentaire — ${post.title}`,
      html: buildKeyValuesEmailHtml(`Commentaire en attente — ${post.title}`, 'À modérer dans l’admin.', [
        { label: 'Auteur', value: data.author }, { label: 'Email', value: data.email }, { label: 'Message', value: data.body },
      ]),
      eventType: 'comment',
    });
  }
  res.status(201).json({ ok: true, message: 'Merci ! Ton commentaire sera publié après modération.' });
}));

export default router;
