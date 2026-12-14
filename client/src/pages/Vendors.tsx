/*
 * @id     cmscore.pages_vendors
 * @do     gerer_vendeurs
 * @role   ui
 * @layer  ui
 * @human  Page admin « Marketplace » : gérer les vendeurs (fiche, logo, e-mail, taux de commission, activation) et voir leur nombre de produits.
 */
import { useEffect, useState } from 'react';
import { Plus, Trash2, Pencil, X, Store } from 'lucide-react';
import { apiGet, apiPost, apiPut, apiDelete } from '@/api/client';

interface Vendor { id: number; name: string; slug: string; bio: string; logo_url: string; email: string; commission_rate: number; active: number; product_count: number; }

export function VendorsPage() {
  const [list, setList] = useState<Vendor[]>([]);
  const [editing, setEditing] = useState<Partial<Vendor> | null>(null);
  const load = () => apiGet<Vendor[]>('/api/admin/vendors').then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);

  const save = async () => {
    if (!editing?.name?.trim()) return;
    const body = { name: editing.name, bio: editing.bio || '', logo_url: editing.logo_url || '', email: editing.email || '', commission_rate: editing.commission_rate ?? 15, active: editing.active ?? 1 };
    if (editing.id) await apiPut(`/api/admin/vendors/${editing.id}`, body); else await apiPost('/api/admin/vendors', body);
    setEditing(null); load();
  };
  const del = async (id: number) => { if (!confirm('Supprimer ce vendeur ? Ses produits seront détachés.')) return; await apiDelete(`/api/admin/vendors/${id}`); load(); };

  const inp = 'w-full rounded-lg border border-black/15 bg-white px-3 py-2 text-sm dark:border-white/15 dark:bg-neutral-800';

  return (
    <>
      <div className="topbar-row">
        <div><h1>Marketplace</h1><p>Vendeurs, commissions et vitrines publiques.</p></div>
        <button className="btn" onClick={() => setEditing({ commission_rate: 15, active: 1 })}><Plus className="size-4" /> Nouveau vendeur</button>
      </div>

      {editing && (
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="flex items-center justify-between"><h2>{editing.id ? 'Modifier le vendeur' : 'Nouveau vendeur'}</h2><button className="icon-btn" onClick={() => setEditing(null)}><X className="size-4" /></button></div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <label className="text-sm">Nom<input className={inp} value={editing.name || ''} onChange={e => setEditing({ ...editing, name: e.target.value })} /></label>
            <label className="text-sm">E-mail<input className={inp} value={editing.email || ''} onChange={e => setEditing({ ...editing, email: e.target.value })} /></label>
            <label className="text-sm">Logo (URL)<input className={inp} value={editing.logo_url || ''} onChange={e => setEditing({ ...editing, logo_url: e.target.value })} /></label>
            <label className="text-sm">Commission (%)<input className={inp} type="number" min={0} max={100} value={editing.commission_rate ?? 15} onChange={e => setEditing({ ...editing, commission_rate: Number(e.target.value) })} /></label>
          </div>
          <label className="mt-2 block text-sm">Présentation<textarea className={inp} rows={3} value={editing.bio || ''} onChange={e => setEditing({ ...editing, bio: e.target.value })} /></label>
          <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={(editing.active ?? 1) === 1} onChange={e => setEditing({ ...editing, active: e.target.checked ? 1 : 0 })} /> Vitrine active</label>
          <div className="mt-3"><button className="btn" onClick={save}>Enregistrer</button></div>
        </div>
      )}

      <div className="card">
        {list.length === 0 ? <p className="flex items-center gap-2 py-6 text-neutral-500"><Store className="size-4" /> Aucun vendeur. Créez-en un.</p> : (
          <div className="grid gap-2">
            {list.map(v => (
              <div key={v.id} className="flex items-center gap-3 rounded-lg border border-black/5 px-3 py-2 dark:border-white/5">
                {v.logo_url ? <img src={v.logo_url} alt="" className="size-8 rounded object-cover" /> : <span className="grid size-8 place-items-center rounded bg-neutral-100 dark:bg-neutral-800"><Store className="size-4 text-neutral-400" /></span>}
                <div className="flex-1">
                  <span className="font-medium">{v.name}</span>
                  <span className="ml-2 text-xs text-neutral-400">/{v.slug} · {v.product_count} produit(s) · {v.commission_rate}%</span>
                </div>
                {v.active === 0 && <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-xs text-neutral-500 dark:bg-neutral-800">inactif</span>}
                <a className="icon-btn" href={`/boutique/${v.slug}`} target="_blank" rel="noreferrer" title="Voir la vitrine">↗</a>
                <button className="icon-btn" onClick={() => setEditing(v)}><Pencil className="size-4" /></button>
                <button className="icon-btn" onClick={() => del(v.id)}><Trash2 className="size-4" /></button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
