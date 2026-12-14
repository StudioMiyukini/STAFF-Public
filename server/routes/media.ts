/*
 * @id     cmscore.routes_media
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « media ».
 */
import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { eq, desc } from 'drizzle-orm';
import { db, one } from '../db/client';
import { media } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { parseBody, parseId, badRequest, notFound } from '../lib/http';
import { UPLOADS_DIR } from '../env';

const router = Router();
fs.mkdirSync(UPLOADS_DIR, { recursive: true });

const MIME_EXT: Record<string, string> = {
  'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif',
  'image/webp': 'webp', 'image/avif': 'avif',
};
// SVG volontairement exclu : un SVG peut porter du script et serait servi inline depuis /uploads
// (même origine) → XSS stocké. Utiliser PNG/WebP.
const MAX_BYTES = 12 * 1024 * 1024;

const uploadSchema = z.object({
  filename: z.string().min(1).max(200),
  dataUrl: z.string().min(1),
  alt: z.string().max(300).optional().default(''),
});

// Upload (data URL base64 — pas de dépendance multipart). Limite portée à 16mb dans index.ts.
router.post('/api/admin/media', requirePermission('media.manage'), async (req, res) => {
  const data = parseBody(uploadSchema, req.body);
  const m = data.dataUrl.match(/^data:([\w/+.-]+);base64,(.+)$/s);
  if (!m) throw badRequest('Fichier invalide : data URL base64 attendue.');
  const mime = m[1].toLowerCase();
  const ext = MIME_EXT[mime];
  if (!ext) throw badRequest('Type non supporté (JPEG, PNG, GIF, WebP, AVIF).');
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length) throw badRequest('Fichier vide.');
  if (buf.length > MAX_BYTES) throw badRequest('Image trop volumineuse (max 12 Mo).');
  const base = data.filename.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 60) || 'image';
  const stored = `${Date.now().toString(36)}-${Math.abs(hash(data.filename + buf.length)).toString(36)}-${base}.${ext}`;
  fs.writeFileSync(path.join(UPLOADS_DIR, stored), buf);
  const rec = await one(db.insert(media).values({
    filename: stored, original_name: data.filename, url: `/uploads/${stored}`,
    mime, size: buf.length, alt: data.alt,
  }).returning());
  res.status(201).json(rec);
});

router.get('/api/admin/media', requireAuth, async (req, res) => {
  const folder = String(req.query.folder || '');
  const base = db.select().from(media);
  const rows = folder ? await base.where(eq(media.folder, folder)).orderBy(desc(media.id)) : await base.orderBy(desc(media.id));
  res.json(rows);
});

/**
 * Texte alternatif d'un media.
 *
 * Sa place est sur le media, pas sur chaque insertion : une image reutilisee dans
 * dix pages ne doit etre decrite qu'une fois, et corriger la description les
 * corrige toutes.
 */
const altSchema = z.object({ alt: z.string().max(300), folder: z.string().max(120).optional(), tags: z.string().max(300).optional() });

router.put('/api/admin/media/:id', requirePermission('media.manage'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const data = parseBody(altSchema, req.body);
  const patch: Record<string, string> = { alt: data.alt.trim() };
  if (data.folder !== undefined) patch.folder = data.folder.trim();
  if (data.tags !== undefined) patch.tags = data.tags.trim();
  const rec = await one(db.update(media).set(patch).where(eq(media.id, id)).returning());
  if (!rec) throw notFound('Média introuvable');
  res.json(rec);
});

router.delete('/api/admin/media/:id', requirePermission('media.manage'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const rec = await one(db.select().from(media).where(eq(media.id, id)));
  if (!rec) throw notFound('Média introuvable');
  try { fs.unlinkSync(path.join(UPLOADS_DIR, rec.filename)); } catch { /* fichier déjà absent */ }
  await db.delete(media).where(eq(media.id, id));
  res.json({ ok: true });
});

function hash(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) { h = (h << 5) - h + s.charCodeAt(i); h |= 0; }
  return h;
}

export default router;
