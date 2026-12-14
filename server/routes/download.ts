/*
 * @id     cmscore.routes_download
 * @do     servir_telechargement_protege
 * @role   securite
 * @layer  infra
 * @human  Téléchargements protégés : /api/dl/:id sert un média, en exigeant une connexion (admin ou client) si le fichier est marqué « gated ».
 */
import { Router, type Request, type Response, type NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { db, one } from '../db/client';
import { media } from '../db/schema';
import { isAuthed, isCustomerAuthed, requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';

const router = Router();

/**
 * Défense du bypass : les fichiers « gated » vivent dans /uploads, servi
 * statiquement. Sans ce garde, l'URL directe (/uploads/xxx) court-circuiterait
 * complètement /api/dl. Monté AVANT express.static('/uploads'), il refait la
 * vérification de gating sur le chemin demandé.
 * NB : une requête base par accès /uploads ; à mettre en cache si nécessaire.
 */
export async function gateUploads(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const url = '/uploads' + decodeURIComponent(req.path);
    const m = await one(db.select({ gated: media.gated }).from(media).where(eq(media.url, url)));
    if (m?.gated === 1 && !isAuthed(req) && !isCustomerAuthed(req)) {
      res.status(401).json({ error: 'Connexion requise pour ce téléchargement' }); return;
    }
  } catch { /* en cas d'erreur DB, on ne bloque pas les fichiers non protégés */ }
  next();
}

/** Sert un média ; si « gated », exige une session admin ou client. */
router.get('/api/dl/:id', async (req, res) => {
  const m = await one(db.select().from(media).where(eq(media.id, Number(req.params.id))));
  if (!m) { res.status(404).json({ error: 'Fichier introuvable' }); return; }
  if (m.gated === 1 && !isAuthed(req) && !isCustomerAuthed(req)) {
    res.status(401).json({ error: 'Connexion requise pour ce téléchargement' }); return;
  }
  res.redirect(m.url);
});

const gateSchema = z.object({ gated: z.boolean() });
/** Bascule la protection d'un média (admin). */
router.patch('/api/admin/media/:id/gated', requirePermission('media.manage'), async (req, res) => {
  const parsed = gateSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'gated requis' }); return; }
  await db.update(media).set({ gated: parsed.data.gated ? 1 : 0 }).where(eq(media.id, Number(req.params.id)));
  res.json({ ok: true });
});
export default router;
