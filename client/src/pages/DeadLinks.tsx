/*
 * @id     cmscore.pages_deadlinks
 * @do     afficher_liens_morts
 * @role   ui
 * @layer  ui
 * @human  Page admin « Liens morts » : URLs ayant renvoyé une 404, triées par nombre de visites, avec provenance — pour corriger ou créer une redirection.
 */
import { useEffect, useState } from 'react';
import { Link2Off, Trash2 } from 'lucide-react';
import { apiGet, apiDelete } from '@/api/client';

type Dead = { id: number; path: string; referer: string; hits: number; last_seen: string };

export function DeadLinksPage() {
  const [rows, setRows] = useState<Dead[] | null>(null);
  const load = () => apiGet<Dead[]>('/api/admin/deadlinks').then(setRows).catch(() => setRows([]));
  useEffect(() => { load(); }, []);
  const del = async (id: number) => { await apiDelete(`/api/admin/deadlinks/${id}`); load(); };

  return (
    <>
      <div className="topbar-row"><div><h1>Liens morts</h1><p>URLs ayant renvoyé une erreur 404 — corrigez-les ou créez une redirection.</p></div></div>
      <div className="card">
        {!rows ? <div className="loading">Chargement…</div> : rows.length === 0 ? (
          <p className="flex items-center gap-2 py-6 text-neutral-500"><Link2Off className="size-4" /> Aucun lien mort détecté. 🎉</p>
        ) : (
          <div className="overflow-x-auto">
            <table style={{ width: '100%', fontSize: 14, borderCollapse: 'collapse' }}>
              <thead><tr style={{ textAlign: 'left', color: 'var(--text-muted)' }}>
                <th style={{ padding: '8px 6px' }}>Chemin</th><th>Provenance</th><th style={{ textAlign: 'right' }}>Visites</th><th></th>
              </tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id} style={{ borderTop: '1px solid var(--border)' }}>
                    <td style={{ padding: '8px 6px', fontFamily: 'monospace' }}>{r.path}</td>
                    <td style={{ color: 'var(--text-muted)', maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.referer || '—'}</td>
                    <td style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{r.hits}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button className="icon-btn" title="Retirer" onClick={() => del(r.id)}><Trash2 className="size-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
