/*
 * @id     cmscore.pages_public_search
 * @do     search_page
 * @role   donnee
 * @layer  ui
 * @human  client — module « Search ».
 */
import { useState } from 'react';
import { usePublicSearch } from '@/api/public';

const PAGE_SIZE = 10;

export function SearchPage() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [facet, setFacet] = useState<string | null>(null);
  const res = usePublicSearch(q, page);
  const short = q.trim().length > 0 && q.trim().length < 2;
  const total = res.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const items = res.data?.items ?? [];
  // Facettes : compte par type sur la page courante de résultats.
  const counts = items.reduce<Record<string, number>>((m, r) => { m[r.type] = (m[r.type] || 0) + 1; return m; }, {});
  const shown = facet ? items.filter(r => r.type === facet) : items;

  const onChange = (v: string) => { setQ(v); setPage(1); setFacet(null); };

  return (
    <section style={{ maxWidth: 720, margin: '0 auto' }}>
      <h1>Recherche</h1>
      <input className="search-input" value={q} onChange={e => onChange(e.target.value)} placeholder="Rechercher une page ou un article…" autoFocus />
      {short && <p className="meta">Tape au moins 2 caractères.</p>}
      {q.trim().length >= 2 && (
        <>
          {res.isLoading && <div className="loading">Recherche…</div>}
          {res.data && res.data.items.length === 0 && <div className="empty">Aucun résultat pour « {q} ».</div>}
          {res.data && res.data.items.length > 0 && <p className="meta">{total} résultat(s)</p>}
          {items.length > 0 && Object.keys(counts).length > 1 && (
            <div className="mb-3 flex flex-wrap gap-2">
              <button onClick={() => setFacet(null)}
                className={'rounded-full px-3 py-1 text-sm font-medium ' + (!facet ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300')}>
                Tout <span className="opacity-60">{items.length}</span>
              </button>
              {Object.entries(counts).map(([t, n]) => (
                <button key={t} onClick={() => setFacet(t)}
                  className={'rounded-full px-3 py-1 text-sm font-medium ' + (facet === t ? 'bg-neutral-900 text-white dark:bg-white dark:text-neutral-900' : 'bg-neutral-100 text-neutral-600 hover:bg-neutral-200 dark:bg-neutral-800 dark:text-neutral-300')}>
                  {t} <span className="opacity-60">{n}</span>
                </button>
              ))}
            </div>
          )}
          <div className="search-results">
            {shown.map((r, i) => (
              <a key={i} className="search-result" href={r.url}>
                <span className="search-type">{r.type}</span>
                <span className="search-title">{r.title}</span>
                {r.excerpt && <span className="meta">{r.excerpt}</span>}
              </a>
            ))}
          </div>
          {pages > 1 && (
            <div className="pagination">
              <button className="btn secondary small" type="button" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>← Précédent</button>
              <span className="meta">Page {page} / {pages}</span>
              <button className="btn secondary small" type="button" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Suivant →</button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
