/*
 * @id     cmscore.pages_pages
 * @do     pages_list_page
 * @role   donnee
 * @layer  ui
 * @human  client — module « Pages ».
 */
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from '@tanstack/react-router';
import { Pages, useRestorePage, usePurgePage, type PageInput, type PageRecord } from '@/api/hooks';
import { useToast } from '@/lib/toast';
import { usePublicFeatures } from '@/api/public';
import { PageBuilder } from '@/components/PageBuilder';
import { PublishPanel, StateBadge, stateOf } from '@/components/PublishPanel';
import { normalizePageBlocks, serializePageBlocks, renderPageBlocksToHtml, makePageBlock, type PageBlock } from '@/lib/page-blocks';

export function PagesListPage() {
  const [trash, setTrash] = useState(false);
  const list = Pages.useList(trash);
  const del = Pages.useDelete();
  const restore = useRestorePage();
  const purge = usePurgePage();
  const { push } = useToast();

  const onTrash = (p: PageRecord) => {
    if (!confirm(`Mettre « ${p.title} » à la corbeille ?`)) return;
    del.mutate(p.id, { onSuccess: () => push('Page mise à la corbeille.', 'success') });
  };
  const onPurge = (p: PageRecord) => {
    if (!confirm(`Supprimer DÉFINITIVEMENT « ${p.title} » ? Cette action est irréversible.`)) return;
    purge.mutate(p.id, { onSuccess: () => push('Page supprimée définitivement.') });
  };

  return (
    <>
      <div className="topbar-row">
        <div>
          <h1>Pages</h1>
          <p>{trash ? 'Contenus mis à la corbeille, restaurables.' : 'Pages publiques du site.'}</p>
        </div>
        <div className="actions">
          <button className="btn secondary" onClick={() => setTrash(t => !t)}>
            {trash ? '← Pages actives' : '🗑 Corbeille'}
          </button>
          {!trash && <Link className="btn" to="/admin/pages/new">＋ Créer une page</Link>}
        </div>
      </div>

      <div className="card">
        {list.isLoading && <div className="loading">Chargement…</div>}
        {list.isError && <div className="empty">Erreur de chargement. Réessaie.</div>}
        {list.data?.length === 0 && (
          <div className="empty">
            {trash ? 'La corbeille est vide.' : <>Aucune page pour le moment. <Link to="/admin/pages/new">Créer la première</Link></>}
          </div>
        )}
        {!!list.data?.length && (
          <table className="wp-list">
            <thead><tr><th className="column-primary">Titre</th><th>Slug</th><th>Statut</th><th>Actions</th></tr></thead>
            <tbody>
              {list.data.map(p => (
                <tr key={p.id}>
                  <td className="column-primary">{p.title}<div className="meta">{p.excerpt || 'Sans résumé'}</div></td>
                  <td data-label="Slug"><code>{p.slug}</code></td>
                  <td data-label="Statut"><StateBadge state={stateOf(p)} /></td>
                  <td className="actions" data-label="Actions">
                    {trash ? (
                      <>
                        <button className="btn small" onClick={() => restore.mutate(p.id, { onSuccess: () => push('Page restaurée.', 'success') })}>Restaurer</button>{' '}
                        <button className="btn danger small" onClick={() => onPurge(p)}>Supprimer définitivement</button>
                      </>
                    ) : (
                      <>
                        <Link className="btn small" to="/admin/pages/$id/edit" params={{ id: String(p.id) }}>Modifier</Link>{' '}
                        <a className="btn secondary small" href={`/${p.slug}`} target="_blank" rel="noreferrer">Voir</a>{' '}
                        <button className="btn danger small" onClick={() => onTrash(p)}>Corbeille</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </>
  );
}

const EMPTY: PageInput = {
  title: '', slug: '', excerpt: '', content: '', builder_json: '', published: 1, publish_at: '',
  seo_title: '', seo_description: '', seo_image: '', seo_noindex: 0,
};

export function PageEditPage() {
  const params = useParams({ strict: false }) as { id?: string };
  const revisionsOn = !!usePublicFeatures().data?.revisions;
  const navigate = useNavigate();
  const { push } = useToast();
  const id = params.id ? Number(params.id) : null;
  const existing = Pages.useOne(id);
  const create = Pages.useCreate();
  const update = Pages.useUpdate();
  const [form, setForm] = useState<PageInput>(EMPTY);
  const [blocks, setBlocks] = useState<PageBlock[]>([]);

  useEffect(() => {
    if (!existing.data) return;
    const d = existing.data;
    setForm({
      title: d.title, slug: d.slug, excerpt: d.excerpt, content: d.content, builder_json: d.builder_json,
      published: d.published, publish_at: d.publish_at,
      seo_title: d.seo_title, seo_description: d.seo_description, seo_image: d.seo_image, seo_noindex: d.seo_noindex,
    });
    // Charge les blocs depuis builder_json ; à défaut, importe le HTML existant dans un bloc « HTML brut ».
    const parsed = normalizePageBlocks(d.builder_json);
    if (parsed.length) {
      setBlocks(parsed);
    } else if (d.content?.trim()) {
      const b = makePageBlock('html'); b.html = d.content; setBlocks([b]);
    } else {
      setBlocks([]);
    }
  }, [existing.data]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const payload: PageInput = {
      ...form,
      builder_json: serializePageBlocks(blocks),
      content: renderPageBlocksToHtml(blocks),
    };
    const done = (msg: string) => ({ onSuccess: () => { push(msg, 'success'); navigate({ to: '/admin/pages' }); } });
    if (id) update.mutate({ id, data: payload }, done('Page mise à jour.'));
    else create.mutate(payload, done('Page créée.'));
  };

  if (id && existing.isLoading) return <div className="loading">Chargement…</div>;

  return (
    <form onSubmit={onSubmit}>
      <div className="topbar-row">
        <div><h1>{id ? 'Modifier la page' : 'Nouvelle page'}</h1><p>Paramètres principaux et contenu.</p></div>
        <div className="actions">
          <Link className="btn secondary" to="/admin/pages">← Retour</Link>
          {id && revisionsOn && <Link className="btn secondary" to="/admin/revisions/$type/$id" params={{ type: 'page', id: String(id) }}>Historique</Link>}
          <button className="btn" type="submit" disabled={create.isPending || update.isPending}>
            {(create.isPending || update.isPending) ? 'Enregistrement…' : 'Enregistrer'}
          </button>
        </div>
      </div>

      <div className="card">
        <div className="row">
          <div className="field"><label htmlFor="title">Titre *</label><input id="title" value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required /></div>
          <div className="field"><label htmlFor="slug">Slug</label><input id="slug" value={form.slug} onChange={e => setForm({ ...form, slug: e.target.value })} placeholder="laisse vide pour auto-génération" /></div>
        </div>
        <div className="field"><label htmlFor="excerpt">Résumé</label><textarea id="excerpt" value={form.excerpt} onChange={e => setForm({ ...form, excerpt: e.target.value })} /></div>
      </div>

      <PublishPanel value={form} onChange={patch => setForm(f => ({ ...f, ...patch }))} />

      <div className="card">
        <h2>Contenu de la page</h2>
        <p className="hint">Compose la page en ajoutant des blocs. Le HTML est généré automatiquement à l'enregistrement.</p>
        <PageBuilder blocks={blocks} onChange={setBlocks} />
      </div>
    </form>
  );
}
