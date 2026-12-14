/*
 * @id     cmscore.routes_health
 * @do     exposer_sante
 * @role   orchestration
 * @layer  infra
 * @human  Observabilité : /api/health (statut, disponibilité, mémoire, ping base) et /api/health/live pour les sondes de disponibilité.
 */
import { Router } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '../db/client';
import { estBoucleLocaleDirecte } from '../staff/ops';

const router = Router();
const startedAt = Date.now();

/** Sonde de vivacité minimale (aucune dépendance) — pour load balancer / PM2. */
router.get('/api/health/live', (_req, res) => { res.json({ status: 'ok' }); });

/** État complet : disponibilité, mémoire, et ping de la base PostgreSQL. */
router.get('/api/health', async (req, res) => {
  // Staff (B8) : hors boucle locale directe (tunnel, Internet), aucune information interne — seulement { ok: true }.
  if (!estBoucleLocaleDirecte(req.socket.remoteAddress, req.headers as Record<string, unknown>)) { res.json({ ok: true }); return; }
  let dbOk = false;
  try { await db.execute(sql`SELECT 1`); dbOk = true; } catch { dbOk = false; }
  const mem = process.memoryUsage();
  res.status(dbOk ? 200 : 503).json({
    ok: dbOk,
    status: dbOk ? 'ok' : 'degraded',
    uptimeSeconds: Math.round((Date.now() - startedAt) / 1000),
    database: dbOk ? 'up' : 'down',
    memory: { rssMb: Math.round(mem.rss / 1048576), heapUsedMb: Math.round(mem.heapUsed / 1048576) },
    timestamp: new Date().toISOString(),
  });
});

export default router;
