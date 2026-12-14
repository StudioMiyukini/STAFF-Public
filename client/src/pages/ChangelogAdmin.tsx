/*
 * @id     cmscore.pages_changelog_admin
 * @do     gerer_changelog_admin
 * @role   ui
 * @layer  ui
 * @human  Page admin « Nouveautés » : créer, éditer et supprimer les notes de version (numéro, titre, date, contenu, publication).
 */
import { useState } from 'react';
import { Plus, Trash2, Pencil, X } from 'lucide-react';
import { Releases, type ReleaseRecord } from '@/api/hooks';

const today = () => new Date().toISOString().slice(0, 10);

export function ChangelogAdminPage() {
  const list = Releases.useList();
  const create = Releases.useCreate();
  const update = Releases.useUpdate();
  const del = Releases.useDelete();

  const [editing, setEditing] = useState<Partial<ReleaseRecord> | null>(null);

  const save = () => {
    if (!editing?.title?.trim()) return;
    const payload = { version: editing.version || '', title: editing.title, body: editing.body || '', published: editing.published ?? 1, released_at: editing.released_at || today() };
    if (editing.id) update.mutate({ id: editing.id, data: payload } as any, { onSuccess: () => setEditing(null) });
    else create.mutate(payload as any, { onSuccess: () => setEditing(null) });
  };

  return (
    <>
      <div className="topbar-row">
        <div><h1>Nouveautés</h1><p>Notes de version publiées sur <code>/changelog</code>.</p></div>
        <button className="btn" onClick={() => setEditing({ published: 1, released_at: today() })}><Plus className="size-4" /> Nouvelle note</button>
      </div>

      {editing && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="flex items-center justify-between"><h2>{editing.id ? 'Modifier' : 'Nouvelle note'}</h2><button className="icon-btn" onClick={() => setEditing(null)}><X className="size-4" /></button></div>
          <div className="form-row" style={{ display: 'grid', gap: 10, gridTemplateColumns: '1fr 1fr', marginTop: 10 }}>
            <label>Version<input value={editing.version || ''} onChange={e => setEditing({ ...editing, version: e.target.value })} placeholder="v1.2.0" /></label>
            <label>Date<input type="date" value={(editing.released_at || today()).slice(0, 10)} onChange={e => setEditing({ ...editing, released_at: e.target.value })} /></label>
          </div>
          <label style={{ display: 'block', marginTop: 10 }}>Titre<input value={editing.title || ''} onChange={e => setEditing({ ...editing, title: e.target.value })} placeholder="Ce qui change" /></label>
          <label style={{ display: 'block', marginTop: 10 }}>Contenu (HTML)<textarea rows={5} value={editing.body || ''} onChange={e => setEditing({ ...editing, body: e.target.value })} /></label>
          <label style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 10 }}>
            <input type="checkbox" checked={(editing.published ?? 1) === 1} onChange={e => setEditing({ ...editing, published: e.target.checked ? 1 : 0 })} /> Publiée
          </label>
          <div style={{ marginTop: 12 }}><button className="btn" onClick={save} disabled={create.isPending || update.isPending}>Enregistrer</button></div>
        </div>
      )}

      <div className="card">
        {list.isLoading ? <div className="loading">Chargement…</div> : (list.data || []).length === 0 ? (
          <p className="py-6 text-neutral-500">Aucune note pour l'instant.</p>
        ) : (
          <div className="grid gap-2">
            {(list.data || []).map(r => (
              <div key={r.id} className="flex items-center gap-3 rounded-lg border border-black/5 px-3 py-2 dark:border-white/5">
                {r.version && <span className="rounded bg-neutral-100 px-2 py-0.5 font-mono text-xs dark:bg-neutral-800">{r.version}</span>}
                <span className="flex-1 truncate font-medium">{r.title}</span>
                {r.published === 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">brouillon</span>}
                <span className="text-xs text-neutral-400">{r.released_at?.slice(0, 10)}</span>
                <button className="icon-btn" title="Modifier" onClick={() => setEditing(r)}><Pencil className="size-4" /></button>
                <button className="icon-btn" title="Supprimer" onClick={() => del.mutate(r.id)}><Trash2 className="size-4" /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
