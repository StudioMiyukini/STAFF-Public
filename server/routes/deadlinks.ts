/*
 * @id     cmscore.routes_deadlinks
 * @do     surveiller_liens_morts
 * @role   orchestration
 * @layer  infra
 * @human  Moniteur de liens morts : journalise les réponses 404 (hors bruit d'assets) et expose la liste à l'admin pour corriger ou rediriger.
 */
import { Router } from 'express';
import type { Request, Response, NextFunction } from 'express';
import { sql, eq, desc } from 'drizzle-orm';
import { db } from '../db/client';
import { dead_links } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';

// On ignore le bruit : assets statiques, source maps, favicon…
const IGNORE = /\.(map|ico|png|jpe?g|gif|svg|webp|avif|woff2?|ttf|css|js|txt|xml|json)$/i;

/** Middleware : à placer tôt ; observe le statut final et journalise les 404 GET utiles. */
export function logDeadLinks(req: Request, res: Response, next: NextFunction) {
  res.on('finish', () => {
    if (res.statusCode !== 404 || req.method !== 'GET') return;
    const p = req.path;
    if (IGNORE.test(p)) return;
    const referer = String(req.get('referer') || '').slice(0, 500);
    db.insert(dead_links).values({ path: p.slice(0, 500), referer })
      .onConflictDoUpdate({ target: dead_links.path, set: { hits: sql`${dead_links.hits} + 1`, last_seen: sql`(now() AT TIME ZONE 'utc')::text`, referer } })
      .catch(() => { /* la surveillance ne doit jamais casser une requête */ });
  });
  next();
}

const router = Router();
router.get('/api/admin/deadlinks', requireAuth, async (_req, res) => {
  res.json(await db.select().from(dead_links).orderBy(desc(dead_links.hits)).limit(200));
});
router.delete('/api/admin/deadlinks/:id', requirePermission('content.write'), async (req, res) => {
  await db.delete(dead_links).where(eq(dead_links.id, Number(req.params.id)));
  res.json({ ok: true });
});
export default router;
