/*
 * @id     cmscore.lib_redirects
 * @do     normalize_path
 * @role   orchestration
 * @layer  infra
 * @human  lib serveur — module « redirects ».
 */
import type { RequestHandler } from 'express';
import { eq, sql } from 'drizzle-orm';
import { db } from '../db/client';
import { redirects } from '../db/schema';
import { readFeatureFlags } from '../routes/settings';

interface Rule { id: number; target: string; status: number }

// La table est minuscule et ne bouge que depuis l'admin : on la charge en mémoire
// au démarrage et après chaque écriture. Le middleware reste donc SYNCHRONE et ne
// paie aucun aller-retour SQL sur les requêtes qui ne sont pas redirigées — c'est-
// à-dire la quasi-totalité du trafic.
let cache = new Map<string, Rule>();

/** Normalise un chemin : minuscules, sans slash final (sauf la racine), sans query. */
export function normalizePath(raw: string): string {
  let p = String(raw || '/').split('?')[0].split('#')[0].trim().toLowerCase();
  if (!p.startsWith('/')) p = `/${p}`;
  if (p.length > 1) p = p.replace(/\/+$/, '');
  return p || '/';
}

/** Recharge la table en mémoire. À appeler au démarrage et après toute écriture. */
export async function primeRedirects(): Promise<void> {
  const map = new Map<string, Rule>();
  try {
    for (const r of await db.select().from(redirects).where(eq(redirects.enabled, 1))) {
      map.set(normalizePath(r.source), { id: r.id, target: r.target, status: r.status });
    }
  } catch (err) {
    // Table absente (base très ancienne) : on sert sans redirection plutôt que d'échouer.
    console.warn('[cms-core] redirections indisponibles :', (err as Error).message);
  }
  cache = map;
}

/**
 * Middleware : applique les redirections avant tout autre routage.
 *
 * Monté en tête de pile pour couvrir aussi bien les pages que les anciennes URL
 * de fichiers. Les chemins /api et /uploads sont ignorés : une redirection y
 * casserait l'API ou la médiathèque, jamais le référencement.
 */
export const applyRedirects: RequestHandler = (req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') { next(); return; }
  if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) { next(); return; }
  if (!readFeatureFlags().redirects) { next(); return; }

  const rule = cache.get(normalizePath(req.path));
  if (!rule) { next(); return; }

  // Compteur de passages : utile pour repérer les redirections devenues inutiles.
  // Volontairement non attendu — le visiteur ne doit pas patienter pour une statistique.
  db.update(redirects).set({ hits: sql`hits + 1` }).where(eq(redirects.id, rule.id))
    .catch(() => { /* non bloquant */ });

  const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
  res.redirect(rule.status, rule.target + (rule.target.includes('?') ? '' : query));
};
