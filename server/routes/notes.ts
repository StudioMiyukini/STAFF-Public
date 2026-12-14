/*
 * @id     cmscore.routes_notes
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « notes ».
 */
import { Router, type RequestHandler } from 'express';
import { z } from 'zod';
import { and, eq, like, or, sql, desc } from 'drizzle-orm';
import { db, one } from '../db/client';
import { publiclyVisible } from '../lib/visibility';
import { notes, note_folders, pages, posts } from '../db/schema';
import { isAuthed } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { isSitePrivate } from './settings';
import { parseBody, parseId, notFound } from '../lib/http';

const router = Router();

// Gestion des notes : autorisée à l'admin, OU à un visiteur débloqué quand le site est privé
// (espace de notes partagé derrière le mot de passe du site). Sinon refus.
const requireAuth: RequestHandler = async (req, res, next) => {
  if (isAuthed(req) || (isSitePrivate() && req.session?.siteUnlocked === true)) { next(); return; }
  res.status(401).json({ error: 'Unauthorized' });
};

// Extrait un aperçu texte d'un contenu HTML (pour la liste, sans renvoyer tout le corps).
function snippet(html: string, len = 150): string {
  const t = String(html || '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ').trim();
  return t.length > len ? `${t.slice(0, len).trimEnd()}…` : t;
}

const COLORS = ['', 'yellow', 'green', 'blue', 'pink', 'purple', 'orange', 'gray'];

// ===== Dossiers =====
router.get('/api/admin/note-folders', requireAuth, async (_req, res) => {
  const folders = await db.select().from(note_folders).orderBy(note_folders.sort_order, note_folders.id);
  const counts = await db.select({ folder_id: notes.folder_id, n: sql<number>`count(*)` })
    .from(notes).where(eq(notes.archived, 0)).groupBy(notes.folder_id);
  const byId = new Map(counts.map(c => [c.folder_id, c.n]));
  res.json(folders.map(f => ({ id: f.id, name: f.name, count: byId.get(f.id) || 0 })));
});

const folderSchema = z.object({ name: z.string().min(1).max(80) });

router.post('/api/admin/note-folders', requirePermission('content.write'), async (req, res) => {
  const data = parseBody(folderSchema, req.body);
  const rec = await one(db.insert(note_folders).values({ name: data.name.trim() }).returning());
  if (!rec) throw new Error('Création du dossier impossible');
  res.status(201).json({ id: rec.id, name: rec.name, count: 0 });
});

router.put('/api/admin/note-folders/:id', requirePermission('content.write'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const data = parseBody(folderSchema, req.body);
  const rec = await one(db.update(note_folders).set({ name: data.name.trim() }).where(eq(note_folders.id, id)).returning());
  if (!rec) throw notFound('Dossier introuvable');
  res.json({ id: rec.id, name: rec.name });
});

router.delete('/api/admin/note-folders/:id', requirePermission('content.delete'), async (req, res) => {
  const id = parseId(String(req.params.id));
  await db.update(notes).set({ folder_id: 0 }).where(eq(notes.folder_id, id)); // détache les notes
  await db.delete(note_folders).where(eq(note_folders.id, id));
  res.json({ ok: true });
});

// ===== Notes =====
router.get('/api/admin/notes', requireAuth, async (req, res) => {
  const archived = req.query.archived === '1' ? 1 : 0;
  const folder = req.query.folder ? Number(req.query.folder) : null;
  const q = String(req.query.q || '').trim();

  const conds = [eq(notes.archived, archived)];
  if (folder != null && Number.isFinite(folder)) conds.push(eq(notes.folder_id, folder));
  if (q) conds.push(or(like(notes.title, `%${q}%`), like(notes.content, `%${q}%`))!);

  const rows = await db.select({
    id: notes.id, title: notes.title, content: notes.content, folder_id: notes.folder_id,
    color: notes.color, pinned: notes.pinned, archived: notes.archived, updated_at: notes.updated_at,
  }).from(notes).where(and(...conds)).orderBy(desc(notes.pinned), desc(notes.updated_at));

  res.json(rows.map(r => ({
    id: r.id, title: r.title, snippet: snippet(r.content), folder_id: r.folder_id,
    color: r.color, pinned: r.pinned, archived: r.archived, updated_at: r.updated_at,
  })));
});

router.get('/api/admin/notes/:id', requireAuth, async (req, res) => {
  const id = parseId(String(req.params.id));
  const rec = await one(db.select().from(notes).where(eq(notes.id, id)));
  if (!rec) throw notFound('Note introuvable');
  res.json(rec);
});

const createSchema = z.object({
  title: z.string().max(300).optional().default(''),
  content: z.string().optional().default(''),
  folder_id: z.coerce.number().int().min(0).optional().default(0),
});

router.post('/api/admin/notes', requirePermission('content.write'), async (req, res) => {
  const data = parseBody(createSchema, req.body);
  const rec = await one(db.insert(notes).values({
    title: data.title, content: data.content, folder_id: data.folder_id,
  }).returning());
  res.status(201).json(rec);
});

const updateSchema = z.object({
  title: z.string().max(300).optional(),
  content: z.string().optional(),
  folder_id: z.coerce.number().int().min(0).optional(),
  color: z.enum(COLORS as [string, ...string[]]).optional(),
  pinned: z.coerce.number().int().min(0).max(1).optional(),
  archived: z.coerce.number().int().min(0).max(1).optional(),
});

router.put('/api/admin/notes/:id', requirePermission('content.write'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const data = parseBody(updateSchema, req.body);
  const patch: Record<string, unknown> = { updated_at: sql`(now() AT TIME ZONE 'utc')::text` };
  for (const k of ['title', 'content', 'folder_id', 'color', 'pinned', 'archived'] as const) {
    if (data[k] !== undefined) patch[k] = data[k];
  }
  const rec = await one(db.update(notes).set(patch).where(eq(notes.id, id)).returning());
  if (!rec) throw notFound('Note introuvable');
  res.json({ ok: true, id: rec.id, updated_at: rec.updated_at });
});

router.delete('/api/admin/notes/:id', requirePermission('content.delete'), async (req, res) => {
  const id = parseId(String(req.params.id));
  await db.delete(notes).where(eq(notes.id, id));
  res.json({ ok: true });
});

// ===== Public : note embarquée dans une page (bloc « note » du page builder) =====
router.get('/api/public/notes/:id', async (req, res) => {
  const id = parseId(String(req.params.id));
  const rec = await one(db.select({ id: notes.id, title: notes.title, content: notes.content, color: notes.color })
    .from(notes).where(and(eq(notes.id, id), eq(notes.archived, 0))).limit(1));
  if (!rec) throw notFound('Note introuvable');
  // On ne divulgue publiquement une note QUE si elle est réellement intégrée (bloc « note » →
  // data-note-id) dans une page ou un article PUBLIÉ. Sinon 404 → empêche l'énumération des notes.
  const needle = `data-note-id="${id}"`;
  const inPage = await one(db.select({ id: pages.id }).from(pages).where(and(publiclyVisible(pages), like(pages.content, `%${needle}%`))));
  const inPost = inPage ? undefined : await one(db.select({ id: posts.id }).from(posts).where(and(publiclyVisible(posts), like(posts.content, `%${needle}%`))));
  if (!inPage && !inPost) throw notFound('Note introuvable');
  res.json(rec);
});

export default router;
