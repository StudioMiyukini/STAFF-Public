/*
 * @id     cmscore.pages_changelog
 * @do     afficher_changelog
 * @role   ui
 * @layer  ui
 * @human  Page publique « Nouveautés » : notes de version publiées, présentées en frise, de la plus récente à la plus ancienne.
 */
import { Tag } from 'lucide-react';
import { usePublicReleases } from '@/api/public';
import { sanitizeHtml } from '@/lib/sanitize';

const fmt = (d: string) => d ? new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

export function ChangelogPage() {
  const q = usePublicReleases();
  const items = q.data || [];
  return (
    <div className="mx-auto max-w-2xl py-10">
      <h1 className="text-2xl font-bold">Nouveautés</h1>
      <p className="mt-1 text-neutral-500">Les évolutions récentes du site.</p>
      {q.isLoading ? <p className="mt-6 text-neutral-500">Chargement…</p> : items.length === 0 ? (
        <p className="mt-6 text-neutral-500">Aucune note de version pour l'instant.</p>
      ) : (
        <ol className="mt-8 space-y-8 border-l border-black/10 pl-6 dark:border-white/10">
          {items.map(r => (
            <li key={r.id} className="relative">
              <span className="absolute -left-[31px] top-1 grid size-4 place-items-center rounded-full bg-[var(--accent,#7c5cff)]" />
              <div className="flex flex-wrap items-center gap-2">
                {r.version && <span className="inline-flex items-center gap-1 rounded-full bg-neutral-100 px-2 py-0.5 font-mono text-xs font-medium dark:bg-neutral-800"><Tag className="size-3" />{r.version}</span>}
                <h2 className="text-lg font-semibold">{r.title}</h2>
                <span className="ml-auto text-xs text-neutral-400">{fmt(r.released_at)}</span>
              </div>
              {r.body && <div className="rich mt-2 text-sm text-neutral-700 dark:text-neutral-300" dangerouslySetInnerHTML={{ __html: sanitizeHtml(r.body) }} />}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
