/*
 * @id     cmscore.pages_audit
 * @do     audit_page
 * @role   donnee
 * @layer  ui
 * @human  client — module « Audit ».
 */
import { useState } from 'react';
import { useAuditLog, useClearAuditLog } from '@/api/hooks';
import { useToast } from '@/lib/toast';

const PAGE = 100;

/** Journal des écritures d'administration : qui a changé quoi, quand, depuis où. */
export function AuditPage() {
  const [q, setQ] = useState('');
  const [offset, setOffset] = useState(0);
  const log = useAuditLog({ q, limit: PAGE, offset });
  const clear = useClearAuditLog();
  const { push } = useToast();

  const total = log.data?.total ?? 0;

  const onClear = () => {
    if (!confirm('Vider entièrement le journal d’audit ? Cette action est irréversible.')) return;
    clear.mutate(undefined, { onSuccess: () => { push('Journal vidé.'); setOffset(0); } });
  };

  return (
    <>
      <div className="topbar-row">
        <div>
          <h1>Journal d’audit</h1>
          <p>{total} écriture{total > 1 ? 's' : ''} enregistrée{total > 1 ? 's' : ''}.</p>
        </div>
        <button className="btn btn-ghost" onClick={onClear} disabled={clear.isPending}>Vider le journal</button>
      </div>

      <div className="card">
        <div className="form-row">
          <input type="search" placeholder="Filtrer par compte, entité ou action…"
            value={q} onChange={e => { setQ(e.target.value); setOffset(0); }} />
        </div>
        <table className="table">
          <thead><tr><th>Date</th><th>Compte</th><th>Rôle</th><th>Action</th><th>Entité</th><th>Adresse</th></tr></thead>
          <tbody>
            {(log.data?.rows ?? []).map(r => (
              <tr key={r.id}>
                <td className="meta">{r.created_at ? new Date(r.created_at.replace(' ', 'T') + 'Z').toLocaleString('fr-FR') : '—'}</td>
                <td><code>{r.actor}</code></td>
                <td className="meta">{r.role}</td>
                <td>{r.action}</td>
                <td>{r.entity}{r.entity_id && <span className="meta"> #{r.entity_id}</span>}</td>
                <td className="meta">{r.ip}</td>
              </tr>
            ))}
            {!log.data?.rows.length && <tr><td colSpan={6} className="empty">Aucune entrée.</td></tr>}
          </tbody>
        </table>
        {total > PAGE && (
          <div className="actions" style={{ marginTop: 12 }}>
            <button className="btn btn-ghost" disabled={offset === 0} onClick={() => setOffset(o => Math.max(0, o - PAGE))}>← Précédent</button>
            <span className="meta">{offset + 1}–{Math.min(offset + PAGE, total)} sur {total}</span>
            <button className="btn btn-ghost" disabled={offset + PAGE >= total} onClick={() => setOffset(o => o + PAGE)}>Suivant →</button>
          </div>
        )}
      </div>

      <p className="hint">
        La rétention se règle dans <strong>Performance &amp; sécurité</strong> : au-delà, les entrées les plus anciennes sont purgées automatiquement.
      </p>
    </>
  );
}
