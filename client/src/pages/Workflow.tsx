/*
 * @id     cmscore.pages_workflow
 * @do     afficher_console_relecture
 * @role   ui
 * @layer  ui
 * @human  Page admin « Relecture » : file éditoriale des pages et articles par statut (brouillon, en relecture, approuvé, publié) avec les transitions du workflow.
 */
import { useEffect, useState } from 'react';
import { FileText, Newspaper, Send, Check, X, Rocket, Undo2 } from 'lucide-react';
import { apiGet, apiPost } from '@/api/client';

type Item = { kind: 'page' | 'post'; id: number; title: string; slug: string; published: number; workflow_status: string; updated_at: string };
type Action = 'submit' | 'approve' | 'reject' | 'publish' | 'unpublish';

const statusOf = (it: Item): string => it.workflow_status || (it.published ? 'published' : 'draft');
const COLS = [
  { key: 'draft', label: 'Brouillon', tint: 'text-neutral-500' },
  { key: 'review', label: 'En relecture', tint: 'text-amber-600' },
  { key: 'approved', label: 'Approuvé', tint: 'text-blue-600' },
  { key: 'published', label: 'Publié', tint: 'text-emerald-600' },
];
const ACTIONS: Record<string, { a: Action; l: string; icon: any }[]> = {
  draft: [{ a: 'submit', l: 'Soumettre', icon: Send }],
  review: [{ a: 'approve', l: 'Approuver', icon: Check }, { a: 'reject', l: 'Rejeter', icon: X }],
  approved: [{ a: 'publish', l: 'Publier', icon: Rocket }, { a: 'reject', l: 'Renvoyer', icon: Undo2 }],
  published: [{ a: 'unpublish', l: 'Dépublier', icon: Undo2 }],
};

export function WorkflowPage() {
  const [items, setItems] = useState<Item[] | null>(null);
  const [err, setErr] = useState('');
  const load = () => apiGet<Item[]>('/api/admin/workflow').then(setItems).catch(() => setItems([]));
  useEffect(() => { load(); }, []);

  const transition = async (it: Item, action: Action) => {
    setErr('');
    try { await apiPost('/api/admin/workflow/transition', { kind: it.kind, id: it.id, action }); await load(); }
    catch (e: any) { setErr(e?.message || 'Action refusée'); }
  };

  return (
    <>
      <div className="topbar-row"><div><h1>Relecture</h1><p>File éditoriale : faites avancer chaque contenu du brouillon à la publication.</p></div></div>
      {err && <p className="mb-3 text-sm text-red-600">{err}</p>}
      {!items ? <div className="loading">Chargement…</div> : (
        <div className="grid gap-3 lg:grid-cols-4 md:grid-cols-2">
          {COLS.map(col => {
            const list = items.filter(it => statusOf(it) === col.key);
            return (
              <div key={col.key} className="rounded-2xl border border-black/10 bg-white p-3 dark:border-white/10 dark:bg-neutral-900">
                <div className="mb-2 flex items-center gap-2 px-1">
                  <h2 className={'text-sm font-semibold ' + col.tint}>{col.label}</h2>
                  <span className="ml-auto rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-500 dark:bg-neutral-800">{list.length}</span>
                </div>
                <div className="grid gap-1.5">
                  {list.length === 0 && <p className="px-1 py-3 text-center text-xs text-neutral-400">—</p>}
                  {list.map(it => (
                    <div key={it.kind + it.id} className="rounded-lg border border-black/5 bg-neutral-50 p-2 dark:border-white/5 dark:bg-neutral-800/60">
                      <div className="flex items-center gap-1.5">
                        {it.kind === 'page' ? <FileText className="size-3.5 text-neutral-400" /> : <Newspaper className="size-3.5 text-neutral-400" />}
                        <span className="flex-1 truncate text-sm font-medium" title={it.title}>{it.title || '(sans titre)'}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        {(ACTIONS[col.key] || []).map(({ a, l, icon: Icon }) => (
                          <button key={a} onClick={() => transition(it, a)}
                            className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-1 text-xs font-medium hover:bg-neutral-100 dark:bg-neutral-900 dark:hover:bg-neutral-700">
                            <Icon className="size-3" /> {l}
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
