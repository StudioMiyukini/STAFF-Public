/*
 * @id     cmscore.pages_content_types
 * @do     gerer_types_contenu
 * @role   ui
 * @layer  ui
 * @human  Page admin « Contenus personnalisés » : créer des types avec des champs typés (constructeur), puis saisir des entrées via un formulaire généré dynamiquement.
 */
import { useEffect, useState } from 'react';
import { Plus, Trash2, Database, Pencil, X, GripVertical } from 'lucide-react';
import { apiGet, apiPost, apiPut, apiDelete } from '@/api/client';

type FieldType = 'text' | 'textarea' | 'number' | 'boolean' | 'date' | 'url' | 'select' | 'image';
interface Field { key: string; label: string; type: FieldType; required?: boolean; options?: string[]; }
interface CType { id: number; name: string; slug: string; icon: string; fields: Field[]; }
interface Entry { id: number; title: string; slug: string; data: Record<string, any>; published: number; }

const FIELD_TYPES: { v: FieldType; l: string }[] = [
  { v: 'text', l: 'Texte' }, { v: 'textarea', l: 'Texte long' }, { v: 'number', l: 'Nombre' },
  { v: 'boolean', l: 'Oui/Non' }, { v: 'date', l: 'Date' }, { v: 'url', l: 'Lien' },
  { v: 'select', l: 'Choix' }, { v: 'image', l: 'Image (URL)' },
];
const emptyType = (): Partial<CType> => ({ name: '', icon: '📦', fields: [] });

export function ContentTypesPage() {
  const [types, setTypes] = useState<CType[]>([]);
  const [editingType, setEditingType] = useState<Partial<CType> | null>(null);
  const [selected, setSelected] = useState<CType | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [editingEntry, setEditingEntry] = useState<Partial<Entry> | null>(null);

  const loadTypes = () => apiGet<CType[]>('/api/admin/content-types').then(setTypes).catch(() => setTypes([]));
  useEffect(() => { loadTypes(); }, []);
  const loadEntries = (t: CType) => apiGet<Entry[]>(`/api/admin/content-types/${t.id}/entries`).then(setEntries).catch(() => setEntries([]));
  useEffect(() => { if (selected) loadEntries(selected); }, [selected]);

  // ---- type CRUD ----
  const saveType = async () => {
    if (!editingType?.name?.trim()) return;
    const body = { name: editingType.name, icon: editingType.icon || '', fields: editingType.fields || [] };
    if (editingType.id) await apiPut(`/api/admin/content-types/${editingType.id}`, body);
    else await apiPost('/api/admin/content-types', body);
    setEditingType(null); await loadTypes();
  };
  const delType = async (id: number) => { if (!confirm('Supprimer ce type et toutes ses entrées ?')) return; await apiDelete(`/api/admin/content-types/${id}`); setSelected(null); loadTypes(); };
  const setField = (i: number, patch: Partial<Field>) => setEditingType(t => ({ ...t!, fields: (t!.fields || []).map((f, j) => j === i ? { ...f, ...patch } : f) }));
  const addField = () => setEditingType(t => ({ ...t!, fields: [...(t!.fields || []), { key: '', label: '', type: 'text' as FieldType }] }));
  const rmField = (i: number) => setEditingType(t => ({ ...t!, fields: (t!.fields || []).filter((_, j) => j !== i) }));

  // ---- entry CRUD ----
  const saveEntry = async () => {
    if (!selected || !editingEntry) return;
    const body = { type_id: selected.id, title: editingEntry.title || '', data: editingEntry.data || {}, published: editingEntry.published ?? 1 };
    if (editingEntry.id) await apiPut(`/api/admin/content-entries/${editingEntry.id}`, body);
    else await apiPost('/api/admin/content-entries', body);
    setEditingEntry(null); loadEntries(selected);
  };
  const delEntry = async (id: number) => { await apiDelete(`/api/admin/content-entries/${id}`); if (selected) loadEntries(selected); };

  const inp = 'w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-neutral-800';
  const btn = 'rounded-lg px-3 py-2 text-sm font-medium';

  return (
    <>
      <div className="topbar-row">
        <div><h1>Contenus personnalisés</h1><p>Types de contenu et champs sur mesure (à la ACF/CPT).</p></div>
        <button className="btn" onClick={() => setEditingType(emptyType())}><Plus className="size-4" /> Nouveau type</button>
      </div>

      {/* Éditeur de type + constructeur de champs */}
      {editingType && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="flex items-center justify-between"><h2>{editingType.id ? 'Modifier le type' : 'Nouveau type'}</h2><button className="icon-btn" onClick={() => setEditingType(null)}><X className="size-4" /></button></div>
          <div className="mt-3 flex gap-2">
            <input className={inp} style={{ maxWidth: 90 }} value={editingType.icon || ''} onChange={e => setEditingType({ ...editingType, icon: e.target.value })} placeholder="📦" />
            <input className={inp} value={editingType.name || ''} onChange={e => setEditingType({ ...editingType, name: e.target.value })} placeholder="Nom du type (ex. Membres, Recettes…)" />
          </div>
          <div className="mt-4">
            <div className="mb-2 flex items-center justify-between"><h3 className="text-sm font-semibold">Champs</h3><button className={btn + ' bg-neutral-100 dark:bg-neutral-800'} onClick={addField}><Plus className="mr-1 inline size-3.5" />Ajouter un champ</button></div>
            <div className="grid gap-2">
              {(editingType.fields || []).map((f, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg bg-neutral-50 p-2 dark:bg-neutral-800/60">
                  <GripVertical className="size-4 text-neutral-300" />
                  <input className={inp} style={{ maxWidth: 150 }} value={f.label} onChange={e => setField(i, { label: e.target.value, key: f.key || e.target.value.toLowerCase().replace(/[^a-z0-9]+/g, '_') })} placeholder="Libellé" />
                  <input className={inp} style={{ maxWidth: 130 }} value={f.key} onChange={e => setField(i, { key: e.target.value })} placeholder="clé" />
                  <select className={inp} style={{ maxWidth: 130 }} value={f.type} onChange={e => setField(i, { type: e.target.value as FieldType })}>
                    {FIELD_TYPES.map(ft => <option key={ft.v} value={ft.v}>{ft.l}</option>)}
                  </select>
                  {f.type === 'select' && <input className={inp} style={{ maxWidth: 180 }} value={(f.options || []).join(', ')} onChange={e => setField(i, { options: e.target.value.split(',').map(s => s.trim()).filter(Boolean) })} placeholder="options, séparées, par virgule" />}
                  <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={!!f.required} onChange={e => setField(i, { required: e.target.checked })} /> requis</label>
                  <button className="icon-btn" onClick={() => rmField(i)}><Trash2 className="size-4" /></button>
                </div>
              ))}
              {(editingType.fields || []).length === 0 && <p className="py-2 text-sm text-neutral-400">Aucun champ. Ajoutez-en un.</p>}
            </div>
          </div>
          <div className="mt-4"><button className="btn" onClick={saveType}>Enregistrer le type</button></div>
        </div>
      )}

      {/* Liste des types */}
      <div className="grid gap-3 md:grid-cols-2">
        <div className="card">
          <h2>Types</h2>
          <div className="mt-2 grid gap-1.5">
            {types.length === 0 && <p className="py-3 text-sm text-neutral-400">Aucun type. Créez-en un.</p>}
            {types.map(t => (
              <div key={t.id} className={'flex items-center gap-2 rounded-lg border px-3 py-2 ' + (selected?.id === t.id ? 'border-[var(--accent,#7c5cff)] bg-[var(--accent,#7c5cff)]/5' : 'border-black/5 dark:border-white/5')}>
                <span className="text-lg">{t.icon || '📦'}</span>
                <button className="flex-1 text-left" onClick={() => setSelected(t)}>
                  <span className="font-medium">{t.name}</span>
                  <span className="ml-2 text-xs text-neutral-400">{t.fields.length} champ(s) · /{t.slug}</span>
                </button>
                <button className="icon-btn" title="Modifier" onClick={() => setEditingType({ ...t })}><Pencil className="size-4" /></button>
                <button className="icon-btn" title="Supprimer" onClick={() => delType(t.id)}><Trash2 className="size-4" /></button>
              </div>
            ))}
          </div>
        </div>

        {/* Entrées du type sélectionné (formulaire dynamique) */}
        <div className="card">
          {!selected ? <p className="flex items-center gap-2 py-6 text-neutral-500"><Database className="size-4" /> Sélectionnez un type pour gérer ses entrées.</p> : (
            <>
              <div className="flex items-center justify-between">
                <h2>{selected.icon} {selected.name}</h2>
                <button className="btn" onClick={() => setEditingEntry({ data: {}, published: 1 })}><Plus className="size-4" /> Entrée</button>
              </div>

              {editingEntry && (
                <div className="mt-3 rounded-xl border border-black/10 p-3 dark:border-white/10">
                  <input className={inp} value={editingEntry.title || ''} onChange={e => setEditingEntry({ ...editingEntry, title: e.target.value })} placeholder="Titre de l'entrée" />
                  <div className="mt-2 grid gap-2">
                    {selected.fields.map(f => {
                      const v = editingEntry.data?.[f.key];
                      const set = (val: any) => setEditingEntry(en => ({ ...en!, data: { ...en!.data, [f.key]: val } }));
                      return (
                        <label key={f.key} className="block text-sm">
                          <span className="text-xs text-neutral-500">{f.label}{f.required && ' *'}</span>
                          {f.type === 'textarea' ? <textarea className={inp} rows={3} value={v || ''} onChange={e => set(e.target.value)} />
                            : f.type === 'boolean' ? <div><input type="checkbox" checked={!!v} onChange={e => set(e.target.checked)} /></div>
                            : f.type === 'select' ? <select className={inp} value={v || ''} onChange={e => set(e.target.value)}><option value="">—</option>{(f.options || []).map(o => <option key={o} value={o}>{o}</option>)}</select>
                            : <input className={inp} type={f.type === 'number' ? 'number' : f.type === 'date' ? 'date' : f.type === 'url' || f.type === 'image' ? 'url' : 'text'} value={v ?? ''} onChange={e => set(f.type === 'number' ? Number(e.target.value) : e.target.value)} />}
                        </label>
                      );
                    })}
                  </div>
                  <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={(editingEntry.published ?? 1) === 1} onChange={e => setEditingEntry({ ...editingEntry, published: e.target.checked ? 1 : 0 })} /> Publiée</label>
                  <div className="mt-2 flex gap-2"><button className="btn" onClick={saveEntry}>Enregistrer</button><button className={btn + ' text-neutral-500'} onClick={() => setEditingEntry(null)}>Annuler</button></div>
                </div>
              )}

              <div className="mt-3 grid gap-1.5">
                {entries.length === 0 && <p className="py-2 text-sm text-neutral-400">Aucune entrée.</p>}
                {entries.map(en => (
                  <div key={en.id} className="flex items-center gap-2 rounded-lg border border-black/5 px-3 py-2 dark:border-white/5">
                    <span className="flex-1 truncate font-medium">{en.title || '(sans titre)'}</span>
                    {en.published === 0 && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">brouillon</span>}
                    <button className="icon-btn" onClick={() => setEditingEntry({ ...en })}><Pencil className="size-4" /></button>
                    <button className="icon-btn" onClick={() => delEntry(en.id)}><Trash2 className="size-4" /></button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
}
