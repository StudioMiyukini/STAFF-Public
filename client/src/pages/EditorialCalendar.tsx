/*
 * @id     cmscore.pages_editorial_calendar
 * @do     afficher_calendrier_editorial
 * @role   ui
 * @layer  ui
 * @human  Calendrier éditorial : vue d'ensemble des contenus programmés, brouillons et récemment publiés (pages + articles), pour piloter la publication.
 */
import { useMemo } from 'react';
import { CalendarClock, FileText, Newspaper, PenLine, CheckCircle2 } from 'lucide-react';
import { Pages, Posts } from '@/api/hooks';

type Item = { kind: 'page' | 'article'; title: string; slug: string; date: string; status: 'scheduled' | 'draft' | 'published' };

function classify(r: any, kind: Item['kind']): Item {
  const now = Date.now();
  const scheduled = r.publish_at && Date.parse(r.publish_at) > now;
  const status: Item['status'] = scheduled ? 'scheduled' : (r.published === 0 ? 'draft' : 'published');
  const date = r.publish_at || r.published_at || r.updated_at || '';
  return { kind, title: r.title || '(sans titre)', slug: r.slug || '', date, status };
}
const fmt = (d: string) => d ? new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export function EditorialCalendarPage() {
  const pages = Pages.useList();
  const posts = Posts.useList();

  const items = useMemo(() => {
    const all: Item[] = [
      ...((pages.data as any[]) || []).map(r => classify(r, 'page')),
      ...((posts.data as any[]) || []).map(r => classify(r, 'article')),
    ];
    return all;
  }, [pages.data, posts.data]);

  const scheduled = items.filter(i => i.status === 'scheduled').sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  const drafts = items.filter(i => i.status === 'draft');
  const published = items.filter(i => i.status === 'published').sort((a, b) => Date.parse(b.date) - Date.parse(a.date)).slice(0, 20);

  const cols: { key: string; title: string; icon: any; tint: string; list: Item[] }[] = [
    { key: 'scheduled', title: 'Programmés', icon: CalendarClock, tint: 'text-amber-600', list: scheduled },
    { key: 'draft', title: 'Brouillons', icon: PenLine, tint: 'text-neutral-500', list: drafts },
    { key: 'published', title: 'Publiés récemment', icon: CheckCircle2, tint: 'text-emerald-600', list: published },
  ];

  return (
    <>
      <div className="topbar-row">
        <div><h1>Calendrier éditorial</h1><p>Contenus programmés, brouillons et publications récentes — pages &amp; articles.</p></div>
      </div>

      {(pages.isLoading || posts.isLoading) ? <div className="loading">Chargement…</div> : (
        <div className="grid gap-4 sm:grid-cols-3">
          {cols.map(({ key, title, icon: Icon, tint, list }) => (
            <div key={key} className="rounded-2xl border border-black/10 bg-white p-3 dark:border-white/10 dark:bg-neutral-900">
              <div className="mb-2 flex items-center gap-2 px-1">
                <Icon className={'size-4 ' + tint} />
                <h2 className="text-sm font-semibold">{title}</h2>
                <span className="ml-auto rounded-full bg-neutral-100 px-2 py-0.5 text-xs font-medium text-neutral-500 dark:bg-neutral-800">{list.length}</span>
              </div>
              <div className="grid gap-1.5">
                {list.length === 0 && <p className="px-1 py-4 text-center text-xs text-neutral-400">Aucun élément.</p>}
                {list.map((it, i) => (
                  <div key={key + i} className="flex items-center gap-2 rounded-lg border border-black/5 bg-neutral-50 px-3 py-2 dark:border-white/5 dark:bg-neutral-800/60">
                    {it.kind === 'page' ? <FileText className="size-3.5 shrink-0 text-neutral-400" /> : <Newspaper className="size-3.5 shrink-0 text-neutral-400" />}
                    <span className="flex-1 truncate text-sm" title={it.title}>{it.title}</span>
                    <span className="shrink-0 font-mono text-[11px] text-neutral-400">{fmt(it.date)}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
