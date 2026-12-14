/*
 * @id     cmscore.pages_redirects
 * @do     redirects_page
 * @role   donnee
 * @layer  ui
 * @human  client — module « Redirects ».
 */
import { useState } from 'react';
import { Redirects } from '@/api/hooks';
import { useToast } from '@/lib/toast';
import type { RedirectInput, RedirectRow } from '@shared/types';

const BLANK: RedirectInput = { source: '', target: '', status: 301, enabled: 1, note: '' };

/**
 * Table de redirections 301/302. Indispensable pour reprendre un site existant
 * sans perdre son référencement : on y déclare les anciennes URL et leur nouvelle
 * cible, appliquées avant tout autre routage.
 */
export function RedirectsPage() {
  const list = Redirects.useList();
  const create = Redirects.useCreate();
  const update = Redirects.useUpdate();
  const remove = Redirects.useDelete();
  const { push } = useToast();

  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<RedirectInput>(BLANK);

  const set = <K extends keyof RedirectInput>(k: K, v: RedirectInput[K]) => setForm(f => ({ ...f, [k]: v }));

  const startEdit = (r: RedirectRow) => {
    setEditing(r.id);
    setForm({ source: r.source, target: r.target, status: r.status, enabled: r.enabled, note: r.note });
  };
  const cancel = () => { setEditing(null); setForm(BLANK); };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const done = { onSuccess: () => { push('Redirection enregistrée.', 'success'); cancel(); }, onError: (err: any) => push(err?.message || 'Échec.', 'error') };
    if (editing) update.mutate({ id: editing, data: form }, done);
    else create.mutate(form, done);
  };

  const onDelete = (r: RedirectRow) => {
    if (!confirm(`Supprimer la redirection ${r.source} → ${r.target} ?`)) return;
    remove.mutate(r.id, { onSuccess: () => push('Redirection supprimée.') });
  };

  return (
    <>
      <div className="topbar-row">
        <div>
          <h1>Redirections</h1>
          <p>Anciennes URL redirigées vers leur nouvelle adresse, avant tout routage.</p>
        </div>
      </div>

      <div className="card">
        <h2>{editing ? 'Modifier la redirection' : 'Nouvelle redirection'}</h2>
        <form onSubmit={submit}>
          <div className="form-row">
            <label>Chemin source</label>
            <input type="text" required placeholder="/ancienne-page" value={form.source} onChange={e => set('source', e.target.value)} />
            <p className="hint">Normalisé : minuscules, sans slash final. Les chemins /api ne peuvent pas être redirigés.</p>
          </div>
          <div className="form-row">
            <label>Cible</label>
            <input type="text" required placeholder="/nouvelle-page ou https://…" value={form.target} onChange={e => set('target', e.target.value)} />
          </div>
          <div className="form-row">
            <label>Type</label>
            <select value={form.status} onChange={e => set('status', Number(e.target.value))}>
              <option value={301}>301 — permanente (transmet le référencement)</option>
              <option value={302}>302 — temporaire</option>
              <option value={307}>307 — temporaire, méthode préservée</option>
              <option value={308}>308 — permanente, méthode préservée</option>
            </select>
          </div>
          <div className="form-row">
            <label>Note interne</label>
            <input type="text" value={form.note} placeholder="Migration de l’ancien site, mars 2026" onChange={e => set('note', e.target.value)} />
          </div>
          <label className="checkbox-row">
            <input type="checkbox" checked={form.enabled === 1} onChange={e => set('enabled', e.target.checked ? 1 : 0)} /> Active
          </label>
          <div className="actions" style={{ marginTop: 12 }}>
            <button className="btn" type="submit" disabled={create.isPending || update.isPending}>
              {editing ? 'Enregistrer' : 'Ajouter'}
            </button>
            {editing && <button className="btn btn-ghost" type="button" onClick={cancel}>Annuler</button>}
          </div>
        </form>
      </div>

      <div className="card">
        <h2>Redirections ({list.data?.length ?? 0})</h2>
        <table className="table">
          <thead><tr><th>Source</th><th>Cible</th><th>Type</th><th>Passages</th><th>État</th><th></th></tr></thead>
          <tbody>
            {(list.data ?? []).map(r => (
              <tr key={r.id}>
                <td><code>{r.source}</code>{r.note && <div className="meta">{r.note}</div>}</td>
                <td style={{ wordBreak: 'break-all' }}>{r.target}</td>
                <td>{r.status}</td>
                <td>{r.hits}</td>
                <td><span className={`status-badge ${r.enabled ? 'active' : 'inactif'}`}>{r.enabled ? 'Active' : 'Inactive'}</span></td>
                <td className="actions">
                  <button className="btn btn-ghost" onClick={() => startEdit(r)}>Modifier</button>
                  <button className="btn btn-ghost" onClick={() => onDelete(r)}>Supprimer</button>
                </td>
              </tr>
            ))}
            {!list.data?.length && <tr><td colSpan={6} className="empty">Aucune redirection.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
