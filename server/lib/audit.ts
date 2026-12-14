/*
 * @id     cmscore.lib_audit
 * @do     audit_writes
 * @role   orchestration
 * @layer  infra
 * @human  lib serveur — module « audit ».
 */
import type { RequestHandler } from 'express';
import { sql } from 'drizzle-orm';
import { db } from '../db/client';
import { audit_log } from '../db/schema';
import { readFeatureFlags, readSiteSettings } from '../routes/settings';
import { effectiveRole } from './permissions';

/** Verbe métier lisible, déduit de la méthode HTTP. */
const ACTIONS: Record<string, string> = { POST: 'création', PUT: 'modification', PATCH: 'modification', DELETE: 'suppression' };

/**
 * Découpe /api/admin/pages/12/edit en { entity: 'pages', entity_id: '12' }.
 *
 * L'entité est faite des segments de tête qui nomment quelque chose — au plus
 * deux, et jamais au-delà du premier nombre. Un seul segment ne suffisait pas :
 * une route imbriquée comme /api/admin/forum/categories/3 se journalisait sous
 * « forum », et on perdait le type d'objet touché. Deux segments donnent
 * « forum/categories », sans changer les routes plates, qui gardent leur nom.
 *
 * L'identifiant reste le premier segment numérique rencontré.
 */
export function describe(path: string): { entity: string; entityId: string } {
  const parts = path.replace(/^\/api\/(admin\/)?/, '').split('/').filter(Boolean);

  const nommants: string[] = [];
  for (const p of parts) {
    if (/^\d+$/.test(p) || nommants.length === 2) break;
    nommants.push(p);
  }

  return {
    entity: nommants.join('/'),
    entityId: parts.find(p => /^\d+$/.test(p)) ?? '',
  };
}

let lastPrune = 0;

/** Applique la rétention (au plus une fois par heure : le journal est en écriture seule). */
async function pruneOccasionally(): Promise<void> {
  const now = Date.now();
  if (now - lastPrune < 60 * 60 * 1000) return;
  lastPrune = now;
  const keep = readSiteSettings().auditKeep;
  await db.execute(sql`DELETE FROM audit_log WHERE id NOT IN (SELECT id FROM audit_log ORDER BY id DESC LIMIT ${keep})`);
}

/**
 * Middleware : journalise toute écriture d'administration aboutie.
 *
 * Monté une seule fois sur /api/admin, il couvre l'intégralité des routes présentes
 * et à venir — un nouveau module est tracé sans ligne de code supplémentaire.
 * L'enregistrement se fait à la clôture de la réponse : le statut réel est connu,
 * et un échec de journalisation ne peut pas faire échouer la requête métier.
 */
export const auditWrites: RequestHandler = async (req, res, next) => {
  const action = ACTIONS[req.method];
  if (!action || !readFeatureFlags().audit) { next(); return; }

  // La reponse est deja partie : on journalise en tache de fond. Une panne d'ecriture
  // du journal ne doit jamais transformer une requete metier reussie en erreur.
  res.on('finish', () => {
    if (res.statusCode >= 400) return; // on ne trace que ce qui a effectivement changé
    const { entity, entityId } = describe(req.originalUrl.split('?')[0]);
    db.insert(audit_log).values({
      actor: req.session?.admin?.username ?? 'anonyme',
      role: effectiveRole(req),
      action,
      entity,
      entity_id: entityId,
      status: res.statusCode,
      ip: req.ip ?? '',
    })
      .then(() => pruneOccasionally())
      .catch(err => console.warn('[cms-core] journal d’audit indisponible :', err.message));
  });
  next();
};
