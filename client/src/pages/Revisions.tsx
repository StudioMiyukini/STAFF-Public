/*
 * @id     cmscore.pages_revisions
 * @do     revisions_page
 * @role   donnee
 * @layer  ui
 * @human  client — module « Revisions ».
 */
import { useState } from 'react';
import { Link, useParams, useNavigate } from '@tanstack/react-router';
import { useRevisions, useRevision, useRestoreRevision } from '@/api/hooks';
import { useToast } from '@/lib/toast';
import type { RevisionEntity } from '@shared/types';

const LABELS: Record<RevisionEntity, { title: string; back: string }> = {
  page: { title: 'la page', back: '/admin/pages' },
  post: { title: 'l’article', back: '/admin/posts' },
};

/**
 * Historique d'une page ou d'un article : liste des versions archivées, aperçu
 * du contenu et restauration. Restaurer archive d'abord la version courante —
 * l'opération est donc elle-même réversible.
 */
export function RevisionsPage() {
  const params = useParams({ strict: false }) as { type?: string; id?: string };
  const type = (params.type === 'post' ? 'post' : 'page') as RevisionEntity;
  const entityId = Number(params.id) || 0;

  const list = useRevisions(type, entityId);
  const [selected, setSelected] = useState<number | null>(null);
  const detail = useRevision(selected);
  const restore = useRestoreRevision();
  const navigate = useNavigate();
  const { push } = useToast();

  const meta = LABELS[type];
  const editHref = type === 'page' ? `/admin/pages/${entityId}/edit` : `/admin/posts/${entityId}/edit`;

  const onRestore = (id: number) => {
    if (!confirm('Restaurer cette version ? La version actuelle sera archivée avant remplacement.')) return;
    restore.mutate(id, {
      onSuccess: () => { push('Version restaurée.', 'success'); navigate({ to: editHref }); },
      onError: (err: any) => push(err?.message || 'Échec de la restauration.', 'error'),
    });
  };

  return (
    <>
      <div className="topbar-row">
        <div>
          <h1>Historique</h1>
          <p>Versions archivées de {meta.title} #{entityId}.</p>
        </div>
        <div className="actions">
          <Link className="btn btn-ghost" to={editHref}>Retour à l’édition</Link>
          <Link className="btn btn-ghost" to={meta.back}>Liste</Link>
        </div>
      </div>

      <div className="card">
        <h2>Versions ({list.data?.length ?? 0})</h2>
        <table className="table">
          <thead><tr><th>Date</th><th>Titre archivé</th><th>Auteur</th><th>Taille</th><th></th></tr></thead>
          <tbody>
            {(list.data ?? []).map(r => (
              <tr key={r.id}>
                <td className="meta">{r.created_at ? new Date(r.created_at.replace(' ', 'T') + 'Z').toLocaleString('fr-FR') : '—'}</td>
                <td>{r.title || '—'}{r.note && <div className="meta">{r.note}</div>}</td>
                <td className="meta">{r.author}</td>
                <td className="meta">{Math.round(r.size / 1024) || 1} Ko</td>
                <td className="actions">
                  <button className="btn btn-ghost" onClick={() => setSelected(r.id === selected ? null : r.id)}>
                    {selected === r.id ? 'Masquer' : 'Aperçu'}
                  </button>
                  <button className="btn btn-ghost" onClick={() => onRestore(r.id)} disabled={restore.isPending}>Restaurer</button>
                </td>
              </tr>
            ))}
            {!list.data?.length && (
              <tr><td colSpan={5} className="empty">
                Aucune version archivée. L’historique se remplit à chaque enregistrement.
              </td></tr>
            )}
          </tbody>
        </table>
      </div>

      {selected && detail.data && (
        <div className="card">
          <h2>Aperçu de la version du {detail.data.created_at ? new Date(detail.data.created_at.replace(' ', 'T') + 'Z').toLocaleString('fr-FR') : '—'}</h2>
          <dl style={{ display: 'grid', gap: 10 }}>
            {Object.entries(detail.data.payload).map(([k, v]) => (
              <div key={k}>
                <dt className="meta">{k}</dt>
                <dd style={{ margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word', maxHeight: 220, overflow: 'auto' }}>
                  {typeof v === 'string' ? (v || '—') : String(v)}
                </dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </>
  );
}
