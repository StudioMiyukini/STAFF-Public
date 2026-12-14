/*
 * @id     staff.ui.interdits
 * @do     editer_liste_des_refus
 * @role   interface
 * @layer  presentation
 * @human  Staff : page « Interdits » — la liste des refus explicites de l’opérateur (socle des secrets non désactivable, interdits globaux et par rôle modifiables, essai d'une commande).
 */
import { useEffect, useState } from 'react';
import { OctagonX, Trash2, Plus, FlaskConical } from 'lucide-react';
import { apiGet, apiPost, api, apiDelete } from '../api/client';
import { LegendeBadge, LegendeButton, LegendePanel } from '@/components/ui/legende-kit';

interface InterditRow { id: number; portee: string; outil: string; type: 'regex' | 'glob'; motif: string; description: string; actif: boolean }
interface Donnees { socle: string[]; interdits: InterditRow[]; roles: Array<{ id: string; nom: string; interdits: string[] | null }> }

const OUTILS = [['Bash', 'commande (Bash)'], ['ecriture', 'écriture (fichiers ou Bash)'], ['*', 'tout outil'], ['WebFetch', 'WebFetch'], ['Write', 'Write'], ['Edit', 'Edit']];

export function StaffInterdits() {
  const [d, setD] = useState<Donnees | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ portee: 'global', outil: 'Bash', type: 'glob' as 'glob' | 'regex', motif: '', description: '' });
  const [essai, setEssai] = useState({ commande: '', profil_id: '', resultat: '' });
  const charger = () => apiGet<Donnees>('/api/staff/interdits').then(setD).catch((e) => setErr(e.message));
  useEffect(() => { void charger(); }, []);
  const action = async (fn: () => Promise<unknown>) => { setErr(null); try { await fn(); await charger(); } catch (e) { setErr((e as Error).message); } };
  if (!d) return <p className="st-chargement">{err ?? 'Chargement…'}</p>;
  const parPortee = new Map<string, InterditRow[]>();
  for (const i of d.interdits) parPortee.set(i.portee, [...(parPortee.get(i.portee) ?? []), i]);
  const portees = ['global', ...d.roles.map((r) => r.id)];
  return (
    <div className="st-interdits">
      <LegendePanel titre="Interdits" icone={<OctagonX className="size-5" aria-hidden="true" />}>
        <p>Politique : <strong>tout est autorisé d’office</strong>, sauf ce qui figure ici, qui est refusé sans demande (⛔ dans le fil de la session). Chaque action autorisée d’office reste tracée dans le fil.</p>
        <h3>Socle (toujours actif)</h3>
        <ul className="st-liste-simple">{d.socle.map((t) => <li key={t}>🔒 {t}</li>)}</ul>
        {err && <div className="st-alerte">{err}</div>}
      </LegendePanel>

      {portees.map((p) => {
        const role = d.roles.find((r) => r.id === p);
        const lignes = parPortee.get(p) ?? [];
        if (p !== 'global' && !lignes.length && !(role?.interdits?.length)) return null;
        return (
          <LegendePanel key={p} titre={p === 'global' ? 'Interdits globaux (toutes les sessions)' : `Rôle ${role?.nom ?? p}`} serre>
            <ul className="st-liste-interdits">
              {lignes.map((i) => (
                <li key={i.id} className={i.actif ? '' : 'inactif'}>
                  <label className="st-interrupteur" title={i.actif ? 'Actif : cliquer pour suspendre' : 'Suspendu : cliquer pour réactiver'}>
                    <input type="checkbox" checked={i.actif} onChange={() => action(() => api(`/api/staff/interdits/${i.id}`, { method: 'PATCH', body: JSON.stringify({ actif: !i.actif }) }))} />
                  </label>
                  <span className="st-interdit-desc"><strong>{i.description}</strong><small><LegendeBadge ton="nuit">{i.outil}</LegendeBadge> {i.type} <code>{i.motif}</code></small></span>
                  <LegendeButton petit variante="danger" title="Supprimer cet interdit" onClick={() => { if (confirm(`Supprimer l’interdit « ${i.description} » ?`)) void action(() => apiDelete(`/api/staff/interdits/${i.id}`)); }}><Trash2 className="size-4" aria-hidden="true" /></LegendeButton>
                </li>
              ))}
              {role?.interdits?.map((r) => <li key={r} className="st-interdit-role"><span className="st-interdit-desc"><strong>{r}</strong><small>défini dans le rôle (page Rôles)</small></span></li>)}
            </ul>
          </LegendePanel>
        );
      })}

      <LegendePanel titre="Ajouter un interdit" icone={<Plus className="size-5" aria-hidden="true" />} serre>
        <div className="st-form-ligne">
          <label>Portée <select value={f.portee} onChange={(e) => setF({ ...f, portee: e.target.value })}>{portees.map((p) => <option key={p} value={p}>{p === 'global' ? 'toutes les sessions' : `rôle ${p}`}</option>)}</select></label>
          <label>Outil <select value={f.outil} onChange={(e) => setF({ ...f, outil: e.target.value })}>{OUTILS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
          <label>Type <select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as 'glob' | 'regex' })}><option value="glob">motif avec * (simple)</option><option value="regex">expression régulière</option></select></label>
        </div>
        <label>Motif <input value={f.motif} onChange={(e) => setF({ ...f, motif: e.target.value })} placeholder={f.type === 'glob' ? 'npm publish*' : '\\bnpm\\s+publish\\b'} /></label>
        <label>Description <input value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="ex. publication npm" /></label>
        <div><LegendeButton variante="plein" disabled={!f.motif} onClick={() => action(async () => { await apiPost('/api/staff/interdits', f); setF({ ...f, motif: '', description: '' }); })}>Ajouter</LegendeButton></div>
      </LegendePanel>

      <LegendePanel titre="Tester une commande" icone={<FlaskConical className="size-5" aria-hidden="true" />} serre>
        <div className="st-form-ligne">
          <label style={{ flex: 3 }}>Commande Bash <input value={essai.commande} onChange={(e) => setEssai({ ...essai, commande: e.target.value })} placeholder="git push --force origin main" /></label>
          <label>Rôle <select value={essai.profil_id} onChange={(e) => setEssai({ ...essai, profil_id: e.target.value })}><option value="">aucun</option>{d.roles.map((r) => <option key={r.id} value={r.id}>{r.nom ?? r.id}</option>)}</select></label>
        </div>
        <div className="st-form-ligne">
          <LegendeButton disabled={!essai.commande} onClick={async () => {
            const r = await apiPost<{ decision: string; raison: string }>('/api/staff/interdits/essai', { outil: 'Bash', commande: essai.commande, profil_id: essai.profil_id || undefined });
            setEssai({ ...essai, resultat: r.decision === 'deny' ? `⛔ refusé — ${r.raison}` : '✓ autorisé d’office' });
          }}>Tester</LegendeButton>
          {essai.resultat && <strong>{essai.resultat}</strong>}
        </div>
      </LegendePanel>
    </div>
  );
}
