/*
 * @id     cmscore.lib_visibility
 * @do     now_text
 * @role   orchestration
 * @layer  infra
 * @human  lib serveur — module « visibility ».
 */
import { sql, and, eq, or, lte, type SQL } from 'drizzle-orm';
import { pages, posts } from '../db/schema';

// ─────────────────────────────────────────────────────────────────────────────
// Visibilite publique d'un contenu.
//
// Trois conditions se cumulent pour qu'une page ou un article soit public :
//   1. published = 1        publie par la redaction
//   2. deleted_at = ''      pas a la corbeille
//   3. publish_at vide, ou deja passe   (publication programmee)
//
// Ce module est le SEUL endroit qui en decide. Toute lecture publique — API,
// sitemap, flux RSS, recherche, rendu initial du HTML — passe par ici, faute de
// quoi un contenu programme ou mis a la corbeille fuiterait par un chemin oublie.
//
// La publication programmee est filtree A LA LECTURE plutot que par une tache
// periodique : pas de cron a surveiller, pas de fenetre de course entre l'heure
// prevue et le passage du planificateur, et un horaire modifie prend effet
// immediatement.
// ─────────────────────────────────────────────────────────────────────────────

/** Horodatage UTC courant, au format texte des colonnes du socle. */
export const nowText = () => new Date().toISOString().replace('T', ' ').replace('Z', '');

/** Condition SQL de visibilite publique, pour `pages` ou `posts`. */
export function publiclyVisible(table: typeof pages | typeof posts): SQL {
  const now = nowText();
  return and(
    eq(table.published, 1),
    eq(table.deleted_at, ''),
    // Vide = mise en ligne immediate ; sinon la date doit etre atteinte.
    or(eq(table.publish_at, ''), lte(table.publish_at, now)),
  )!;
}

/** Condition SQL « pas a la corbeille » — pour les listes d'administration. */
export function notTrashed(table: typeof pages | typeof posts): SQL {
  return eq(table.deleted_at, '');
}

/** Condition SQL « a la corbeille » — pour l'ecran de corbeille. */
export function trashed(table: typeof pages | typeof posts): SQL {
  return sql`${table.deleted_at} <> ''`;
}

/** Etat editorial lisible d'un contenu, pour l'administration. */
export type ContentState = 'trashed' | 'draft' | 'scheduled' | 'published';

export function contentState(row: { published: number; publish_at: string; deleted_at: string }): ContentState {
  if (row.deleted_at) return 'trashed';
  if (!row.published) return 'draft';
  if (row.publish_at && row.publish_at > nowText()) return 'scheduled';
  return 'published';
}
