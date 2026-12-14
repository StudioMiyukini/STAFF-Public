/*
 * @id     cmscore.routes_backup
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « backup ».
 */
import { Router } from 'express';
import express from 'express';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { clearPublicCache } from '../lib/cache';
import { exportSite, importSite } from '../lib/site-archive';
import { primeSettings } from './settings';
import { primeRedirects } from '../lib/redirects';

/* Sauvegarde et restauration depuis le back-office.
     GET  /api/admin/export  -> site-AAAA-MM-JJ.tar.gz (donnees + medias)
     POST /api/admin/import  <- reinjecte une archive dans l'instance en cours

   La logique vit dans lib/site-archive.ts, partagee avec la ligne de commande
   (npm run export / npm run import) : une sauvegarde est identique qu'elle vienne
   du back-office ou d'une tache planifiee. */

const router = Router();

router.get('/api/admin/export', requireAuth, requirePermission('system.manage'), async (_req, res) => {
  try {
    const { archive } = await exportSite();
    const name = `site-${new Date().toISOString().slice(0, 10)}.tar.gz`;
    res.setHeader('Content-Type', 'application/gzip');
    res.setHeader('Content-Disposition', `attachment; filename="${name}"`);
    res.setHeader('Content-Length', String(archive.length));
    res.end(archive);
  } catch (e) {
    if (!res.headersSent) res.status(500).json({ error: 'Export impossible : ' + String((e as Error).message || e) });
  }
});

router.post('/api/admin/import', requireAuth, requirePermission('system.manage'),
  express.raw({ type: () => true, limit: '256mb' }), async (req, res) => {
    const buf = req.body as Buffer;
    if (!Buffer.isBuffer(buf) || !buf.length) { res.status(400).json({ error: 'Archive vide.' }); return; }
    try {
      const stats = await importSite(buf);
      // Les reglages et redirections viennent d'etre remplaces : on relit les caches.
      await primeSettings();
      await primeRedirects();
      clearPublicCache();
      res.json({ ok: true, ...stats });
    } catch (e) {
      res.status(500).json({ error: 'Import impossible : ' + String((e as Error).message || e) });
    }
  });

export default router;
