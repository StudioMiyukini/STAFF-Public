/*
 * @id     cmscore.routes_redirects
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « redirects ».
 */
import { Router } from 'express';
import { z } from 'zod';
import { eq, desc } from 'drizzle-orm';
import { db, one } from '../db/client';
import { redirects } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { parseBody, parseId, notFound, conflict } from '../lib/http';
import { requireFeature } from './settings';
import { primeRedirects, normalizePath } from '../lib/redirects';

const router = Router();
const guard = [requireAuth, requireFeature('redirects')] as const;

const schema = z.object({
  source: z.string().min(1).max(500),
  target: z.string().min(1).max(1000),
  status: z.coerce.number().refine(v => v === 301 || v === 302 || v === 307 || v === 308, 'Statut attendu : 301, 302, 307 ou 308'),
  enabled: z.coerce.number().min(0).max(1),
  note: z.string().max(300).default(''),
});

/** Refuse les boucles évidentes et les cibles hors du site sans schéma explicite. */
function validate(source: string, target: string): string | null {
  if (normalizePath(source) === normalizePath(target)) return 'La source et la cible sont identiques (boucle infinie).';
  if (!/^https?:\/\//i.test(target) && !target.startsWith('/')) return 'La cible doit être un chemin (/…) ou une URL absolue (https://…).';
  if (normalizePath(source).startsWith('/api')) return 'Les chemins /api ne peuvent pas être redirigés.';
  return null;
}

router.get('/api/admin/redirects', ...guard, async (_req, res) => {
  res.json(await db.select().from(redirects).orderBy(desc(redirects.id)));
});

router.post('/api/admin/redirects', ...guard, requirePermission('settings.manage'), async (req, res) => {
  const data = parseBody(schema, req.body);
  const source = normalizePath(data.source);
  const problem = validate(source, data.target);
  if (problem) throw conflict(problem);
  if (await one(db.select().from(redirects).where(eq(redirects.source, source)))) {
    throw conflict('Une redirection existe déjà pour ce chemin.');
  }
  const row = await one(db.insert(redirects).values({ ...data, source }).returning());
  await primeRedirects();
  res.status(201).json(row);
});

router.put('/api/admin/redirects/:id', ...guard, requirePermission('settings.manage'), async (req, res) => {
  const id = parseId(String(req.params.id));
  const data = parseBody(schema, req.body);
  const source = normalizePath(data.source);
  const problem = validate(source, data.target);
  if (problem) throw conflict(problem);
  const clash = await one(db.select().from(redirects).where(eq(redirects.source, source)));
  if (clash && clash.id !== id) throw conflict('Une autre redirection utilise déjà ce chemin.');
  const row = await one(db.update(redirects).set({ ...data, source }).where(eq(redirects.id, id)).returning());
  if (!row) throw notFound('Redirection introuvable');
  await primeRedirects();
  res.json(row);
});

router.delete('/api/admin/redirects/:id', ...guard, requirePermission('settings.manage'), async (req, res) => {
  const id = parseId(String(req.params.id));
  await db.delete(redirects).where(eq(redirects.id, id));
  await primeRedirects();
  res.json({ ok: true });
});

export default router;
