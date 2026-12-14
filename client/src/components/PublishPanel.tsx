/*
 * @id     cmscore.components_publish_panel
 * @do     definir_types_publish_fields
 * @role   donnee
 * @layer  ui
 * @human  client — module « PublishPanel ».
 */
import { MediaField } from '@/components/MediaPicker';
import type { ContentState } from '@shared/types';

/**
 * Panneau « Publication & référencement », partagé par l'éditeur de pages et
 * celui d'articles : statut, mise en ligne programmée, et champs SEO propres au
 * contenu. Le mutualiser garantit que les deux éditeurs restent identiques quand
 * un champ est ajouté.
 */

export interface PublishFields {
  published?: number;
  publish_at?: string;
  seo_title?: string;
  seo_description?: string;
  seo_image?: string;
  seo_noindex?: number;
}

/** `datetime-local` attend « AAAA-MM-JJTHH:MM » ; la base stocke « AAAA-MM-JJ HH:MM:SS » en UTC. */
function toLocalInput(utc: string): string {
  if (!utc) return '';
  const d = new Date(utc.replace(' ', 'T') + 'Z');
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalInput(local: string): string {
  if (!local) return '';
  const d = new Date(local);
  if (Number.isNaN(d.getTime())) return '';
  return d.toISOString().replace('T', ' ').replace('Z', '');
}

/** État éditorial déduit du formulaire, pour un retour immédiat à la saisie. */
export function stateOf(f: PublishFields): ContentState {
  if (!f.published) return 'draft';
  if (f.publish_at && new Date(f.publish_at.replace(' ', 'T') + 'Z') > new Date()) return 'scheduled';
  return 'published';
}

const LABELS: Record<ContentState, { text: string; cls: string }> = {
  published: { text: 'En ligne', cls: 'published' },
  scheduled: { text: 'Programmé', cls: 'draft' },
  draft: { text: 'Brouillon', cls: 'draft' },
  trashed: { text: 'À la corbeille', cls: 'inactif' },
};

export function StateBadge({ state }: { state: ContentState }) {
  const l = LABELS[state];
  return <span className={`status-badge ${l.cls}`}>{l.text}</span>;
}

export function PublishPanel({ value, onChange }: { value: PublishFields; onChange: (patch: PublishFields) => void }) {
  const state = stateOf(value);
  const scheduled = state === 'scheduled';

  return (
    <>
      <div className="card">
        <h2>Publication <StateBadge state={state} /></h2>

        <div className="row">
          <div className="field">
            <label htmlFor="published">Statut</label>
            <select id="published" value={value.published ?? 1}
              onChange={e => onChange({ published: Number(e.target.value) })}>
              <option value={1}>Publié</option>
              <option value={0}>Brouillon</option>
            </select>
          </div>
          <div className="field">
            <label htmlFor="publish_at">Mise en ligne</label>
            <input id="publish_at" type="datetime-local"
              value={toLocalInput(value.publish_at ?? '')}
              onChange={e => onChange({ publish_at: fromLocalInput(e.target.value) })} />
            <p className="hint">
              Vide = immédiate. Une date future garde le contenu invisible du public jusqu'à
              l'heure choisie — aucune tâche planifiée n'est nécessaire.
            </p>
          </div>
        </div>

        {scheduled && (
          <p className="hint" style={{ color: 'var(--warning)' }}>
            Programmé pour le {new Date(value.publish_at!.replace(' ', 'T') + 'Z').toLocaleString('fr-FR')} —
            invisible du public, du sitemap et de la recherche jusque-là.
          </p>
        )}
        {value.publish_at && (
          <button type="button" className="btn btn-ghost" onClick={() => onChange({ publish_at: '' })}>
            Publier immédiatement
          </button>
        )}
      </div>

      <div className="card">
        <h2>Référencement</h2>
        <p className="meta">
          Ces champs priment sur les valeurs de repli de <strong>SEO &amp; découvrabilité</strong>.
          Laissés vides, le titre et le résumé du contenu sont utilisés.
        </p>

        <div className="field">
          <label htmlFor="seo_title">Titre pour les moteurs</label>
          <input id="seo_title" maxLength={200} value={value.seo_title ?? ''}
            placeholder="Laisser vide pour reprendre le titre de la page"
            onChange={e => onChange({ seo_title: e.target.value })} />
        </div>

        <div className="field">
          <label htmlFor="seo_description">Description</label>
          <textarea id="seo_description" rows={3} maxLength={400} value={value.seo_description ?? ''}
            placeholder="Laisser vide pour reprendre le résumé"
            onChange={e => onChange({ seo_description: e.target.value })} />
          <p className="hint">{(value.seo_description ?? '').length} / 400 — environ 155 caractères sont affichés par Google.</p>
        </div>

        <MediaField label="Image de partage" value={value.seo_image ?? ''}
          onChange={url => onChange({ seo_image: url })}
          placeholder="Laisser vide pour l'image de repli du site" />

        <label className="checkbox-row">
          <input type="checkbox" checked={!!value.seo_noindex}
            onChange={e => onChange({ seo_noindex: e.target.checked ? 1 : 0 })} />
          Ne pas indexer ce contenu
        </label>
        {!!value.seo_noindex && (
          <p className="hint" style={{ color: 'var(--warning)' }}>
            Retiré du sitemap et marqué « noindex,nofollow ». Le contenu reste accessible par son URL.
          </p>
        )}
      </div>
    </>
  );
}
