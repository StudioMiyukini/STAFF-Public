/*
 * @id     cmscore.pages_tags
 * @do     afficher_nuage_tags
 * @role   ui
 * @layer  ui
 * @human  Page publique « Thèmes » : nuage de catégories d'articles, taille proportionnelle au nombre de publications, liens vers les archives.
 */
import { Link } from '@tanstack/react-router';
import { useTaxonomies } from '@/api/public';

export function TagsPage() {
  const tax = useTaxonomies();
  const items = tax.data || [];
  const max = Math.max(1, ...items.map(i => i.count));
  return (
    <div className="mx-auto max-w-3xl py-10">
      <h1 className="text-2xl font-bold">Thèmes</h1>
      <p className="mt-1 text-neutral-500">Explorez les articles par catégorie.</p>
      {tax.isLoading ? <p className="mt-6 text-neutral-500">Chargement…</p> : items.length === 0 ? (
        <p className="mt-6 text-neutral-500">Aucune catégorie pour l'instant.</p>
      ) : (
        <div className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-2">
          {items.map(t => {
            const scale = 0.9 + (t.count / max) * 1.3; // 0.9rem → ~2.2rem
            return (
              <Link key={t.name} to="/blog/categorie/$cat" params={{ cat: t.name }}
                className="font-medium text-neutral-700 transition-colors hover:text-[var(--accent,#7c5cff)] dark:text-neutral-200"
                style={{ fontSize: `${scale}rem` }}>
                {t.name} <span className="align-super text-[0.6em] text-neutral-400">{t.count}</span>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
