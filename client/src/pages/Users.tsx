/*
 * @id     cmscore.pages_users
 * @do     users_page
 * @role   donnee
 * @layer  ui
 * @human  client — module « Users ».
 */
import { useState } from 'react';
import { useAdminUsers, useRoles, useCreateAdminUser, useUpdateAdminUser, useDeleteAdminUser, useChangeOwnPassword, useMe, usePermission } from '@/api/hooks';
import { useToast } from '@/lib/toast';
import { ROLE_PERMISSIONS, type AdminUser, type AdminUserInput, type Role } from '@shared/types';
import { TwoFactorSettings } from '@/components/TwoFactorSettings';
import { ActiveSessions } from '@/components/ActiveSessions';

const BLANK: AdminUserInput = { username: '', display_name: '', email: '', role: 'editor', active: 1, password: '' };

/**
 * Équipe & rôles. Les permissions affichées ici sont celles appliquées côté serveur :
 * masquer un bouton n'est qu'un confort, chaque route vérifie le rôle de son côté.
 */
export function UsersPage() {
  const list = useAdminUsers();
  const roles = useRoles();
  const me = useMe();
  const canManage = usePermission('users.manage');
  const create = useCreateAdminUser();
  const update = useUpdateAdminUser();
  const remove = useDeleteAdminUser();
  const { push } = useToast();

  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<AdminUserInput>(BLANK);

  const set = <K extends keyof AdminUserInput>(k: K, v: AdminUserInput[K]) => setForm(f => ({ ...f, [k]: v }));

  const startEdit = (u: AdminUser) => {
    setEditing(u.id);
    setForm({ username: u.username, display_name: u.display_name, email: u.email, role: u.role, active: u.active, password: '' });
  };
  const cancel = () => { setEditing(null); setForm(BLANK); };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const done = { onSuccess: () => { push('Compte enregistré.', 'success'); cancel(); }, onError: (err: any) => push(err?.message || 'Échec.', 'error') };
    if (editing) update.mutate({ id: editing, data: form }, done);
    else create.mutate(form, done);
  };

  const onDelete = (u: AdminUser) => {
    if (!confirm(`Supprimer définitivement le compte « ${u.username} » ?`)) return;
    remove.mutate(u.id, { onSuccess: () => push('Compte supprimé.'), onError: (err: any) => push(err?.message || 'Échec.', 'error') });
  };

  return (
    <>
      <div className="topbar-row">
        <div>
          <h1>Équipe &amp; rôles</h1>
          <p>Comptes d’administration et droits appliqués par le serveur.</p>
        </div>
      </div>

      <TwoFactorSettings />
      <ActiveSessions />

      <div className="card">
        <h2>Comptes ({list.data?.length ?? 0})</h2>
        <table className="table">
          <thead><tr><th>Identifiant</th><th>Nom affiché</th><th>Rôle</th><th>Dernière connexion</th><th>État</th><th></th></tr></thead>
          <tbody>
            {(list.data ?? []).map(u => (
              <tr key={u.id}>
                <td>
                  <code>{u.username}</code>
                  {me.data?.id === u.id && <span className="status-badge active" style={{ marginLeft: 6 }}>vous</span>}
                  {u.email && <div className="meta">{u.email}</div>}
                </td>
                <td>{u.display_name || '—'}</td>
                <td>{roles.data?.find(r => r.key === u.role)?.label ?? u.role}</td>
                <td className="meta">{u.last_login_at ? new Date(u.last_login_at).toLocaleString('fr-FR') : 'jamais'}</td>
                <td><span className={`status-badge ${u.active ? 'active' : 'inactif'}`}>{u.active ? 'Actif' : 'Désactivé'}</span></td>
                <td className="actions">
                  {canManage && <button className="btn btn-ghost" onClick={() => startEdit(u)}>Modifier</button>}
                  {canManage && me.data?.id !== u.id && <button className="btn btn-ghost" onClick={() => onDelete(u)}>Supprimer</button>}
                </td>
              </tr>
            ))}
            {!list.data?.length && <tr><td colSpan={6} className="empty">Aucun compte.</td></tr>}
          </tbody>
        </table>
      </div>

      {canManage && (
        <div className="card">
          <h2>{editing ? 'Modifier le compte' : 'Nouveau compte'}</h2>
          <form onSubmit={submit}>
            <div className="form-row">
              <label>Identifiant de connexion</label>
              <input type="text" required minLength={3} value={form.username} onChange={e => set('username', e.target.value)} />
            </div>
            <div className="form-row">
              <label>Nom affiché</label>
              <input type="text" value={form.display_name} onChange={e => set('display_name', e.target.value)} />
            </div>
            <div className="form-row">
              <label>E-mail</label>
              <input type="email" value={form.email} onChange={e => set('email', e.target.value)} />
            </div>
            <div className="form-row">
              <label>Rôle</label>
              <select value={form.role} onChange={e => set('role', e.target.value as Role)}>
                {(roles.data ?? []).map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
              </select>
              <p className="hint">{roles.data?.find(r => r.key === form.role)?.description}</p>
            </div>
            <div className="form-row">
              <label>Mot de passe {editing && <span className="meta">(laisser vide pour ne pas le changer)</span>}</label>
              <input type="password" minLength={editing ? 0 : 10} required={!editing} autoComplete="new-password"
                value={form.password ?? ''} onChange={e => set('password', e.target.value)} />
              <p className="hint">10 caractères minimum, avec au moins une lettre et un chiffre.</p>
            </div>
            <label className="checkbox-row">
              <input type="checkbox" checked={form.active === 1} onChange={e => set('active', e.target.checked ? 1 : 0)} /> Compte actif
            </label>
            <div className="actions" style={{ marginTop: 12 }}>
              <button className="btn" type="submit" disabled={create.isPending || update.isPending}>{editing ? 'Enregistrer' : 'Créer'}</button>
              {editing && <button className="btn btn-ghost" type="button" onClick={cancel}>Annuler</button>}
            </div>
          </form>
        </div>
      )}

      <div className="card">
        <h2>Ce que permet chaque rôle</h2>
        <table className="table">
          <thead><tr><th>Rôle</th><th>Permissions</th></tr></thead>
          <tbody>
            {(roles.data ?? []).map(r => (
              <tr key={r.key}>
                <td><strong>{r.label}</strong><div className="meta">{r.description}</div></td>
                <td className="meta">{(ROLE_PERMISSIONS[r.key] ?? []).join(' · ')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ChangeOwnPassword />
    </>
  );
}

/** Changement de son propre mot de passe : ouvert à tous les rôles. */
function ChangeOwnPassword() {
  const change = useChangeOwnPassword();
  const { push } = useToast();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    change.mutate({ current, next }, {
      onSuccess: () => { push('Mot de passe modifié.', 'success'); setCurrent(''); setNext(''); },
      onError: (err: any) => push(err?.message || 'Échec.', 'error'),
    });
  };

  return (
    <div className="card">
      <h2>Mon mot de passe</h2>
      <form onSubmit={submit}>
        <div className="form-row">
          <label>Mot de passe actuel</label>
          <input type="password" required autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} />
        </div>
        <div className="form-row">
          <label>Nouveau mot de passe</label>
          <input type="password" required minLength={10} autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} />
        </div>
        <button className="btn" type="submit" disabled={change.isPending}>Changer</button>
      </form>
    </div>
  );
}
