/*
 * @id     cmscore.pages_seo
 * @do     seo_page
 * @role   donnee
 * @layer  ui
 * @human  client — module « Seo ».
 */
import { useEffect, useState } from 'react';
import { useSeoSettings, useUpdateSeoSettings, useSeoPreview } from '@/api/hooks';
import { useToast } from '@/lib/toast';
import { DEFAULT_SEO_SETTINGS, type SeoSettings } from '@shared/types';

/**
 * Réglages de découvrabilité : ce que les moteurs et les réseaux sociaux voient.
 * L'aperçu liste les URL réellement exposées par sitemap.xml — c'est le moyen le
 * plus rapide de vérifier qu'un module éteint ne fuite pas dans l'index.
 */
export function SeoPage() {
  const settings = useSeoSettings();
  const preview = useSeoPreview();
  const update = useUpdateSeoSettings();
  const { push } = useToast();
  const [form, setForm] = useState<SeoSettings>(DEFAULT_SEO_SETTINGS);

  useEffect(() => { if (settings.data) setForm(settings.data); }, [settings.data]);

  const set = <K extends keyof SeoSettings>(key: K, value: SeoSettings[K]) => setForm(f => ({ ...f, [key]: value }));

  const onSave = () => update.mutate(form, {
    onSuccess: () => push('Réglages SEO enregistrés.', 'success'),
    onError: (e: any) => push(e?.message || 'Échec de l’enregistrement.', 'error'),
  });

  if (settings.isLoading) return <div className="loading">Chargement…</div>;

  return (
    <>
      <div className="topbar-row">
        <div>
          <h1>SEO &amp; découvrabilité</h1>
          <p>Fichiers générés, métadonnées de partage et autorisation d’indexation.</p>
        </div>
        <button className="btn" onClick={onSave} disabled={update.isPending}>
          {update.isPending ? 'Enregistrement…' : 'Enregistrer'}
        </button>
      </div>

      <div className="card">
        <h2>Fichiers générés</h2>
        <p className="meta">Construits à la volée depuis le contenu publié et les modules actifs. Rien à régénérer après une publication.</p>
        <Toggle label="sitemap.xml" hint="Plan du site pour les moteurs de recherche." href="/sitemap.xml"
          checked={form.sitemapEnabled} onChange={v => set('sitemapEnabled', v)} />
        <Toggle label="robots.txt" hint="Règles d’exploration. Sert « Disallow: / » dès que le site est verrouillé."  href="/robots.txt"
          checked={form.robotsEnabled} onChange={v => set('robotsEnabled', v)} />
        <Toggle label="feed.xml" hint="Flux RSS des articles (ou des pages si le blog est éteint)." href="/feed.xml"
          checked={form.feedEnabled} onChange={v => set('feedEnabled', v)} />
        <div className="form-row">
          <label>Articles dans le flux</label>
          <input type="number" min={1} max={100} value={form.feedSize} onChange={e => set('feedSize', Number(e.target.value))} />
        </div>
      </div>

      <div className="card">
        <h2>Indexation</h2>
        <Toggle
          label="Autoriser l’indexation par les moteurs"
          hint="Décochez pour une préproduction : chaque page reçoit « noindex,nofollow » et robots.txt interdit tout."
          checked={form.indexable} onChange={v => set('indexable', v)} />
        {!form.indexable && (
          <p className="hint" style={{ color: 'var(--warning)' }}>
            Le site est actuellement invisible pour les moteurs de recherche.
          </p>
        )}
        <div className="form-row">
          <label>Vérification Search Console</label>
          <input type="text" value={form.verification} placeholder="contenu de la balise google-site-verification"
            onChange={e => set('verification', e.target.value)} />
        </div>
        <div className="form-row">
          <label>Lignes robots.txt supplémentaires</label>
          <textarea rows={4} value={form.extraRobots} placeholder={'Disallow: /interne\nCrawl-delay: 10'}
            onChange={e => set('extraRobots', e.target.value)} />
        </div>
      </div>

      <div className="card">
        <h2>Partage par défaut</h2>
        <p className="meta">Utilisé quand une page ne fournit ni extrait ni visuel.</p>
        <div className="form-row">
          <label>Description de repli</label>
          <textarea rows={3} maxLength={400} value={form.defaultDescription}
            onChange={e => set('defaultDescription', e.target.value)} />
        </div>
        <div className="form-row">
          <label>Image de partage</label>
          <input type="text" value={form.defaultImage} placeholder="/uploads/og-image.jpg"
            onChange={e => set('defaultImage', e.target.value)} />
        </div>
        <div className="form-row">
          <label>Suffixe des titres</label>
          <input type="text" value={form.titleSuffix} placeholder="— Ma marque"
            onChange={e => set('titleSuffix', e.target.value)} />
        </div>
      </div>

      <div className="card">
        <h2>URL exposées ({preview.data?.entries.length ?? 0})</h2>
        {preview.data && !preview.data.discoverable && (
          <p className="hint" style={{ color: 'var(--warning)' }}>
            Le site n’est pas découvrable (verrouillé ou indexation refusée) : sitemap et flux répondent 404.
          </p>
        )}
        <div style={{ maxHeight: 320, overflow: 'auto' }}>
          <table className="table">
            <thead><tr><th>URL</th><th>Modifié</th><th>Priorité</th></tr></thead>
            <tbody>
              {(preview.data?.entries ?? []).map(e => (
                <tr key={e.loc}>
                  <td style={{ wordBreak: 'break-all' }}>{e.loc}</td>
                  <td className="meta">{e.lastmod || '—'}</td>
                  <td className="meta">{e.priority}</td>
                </tr>
              ))}
              {!preview.data?.entries.length && <tr><td colSpan={3} className="empty">Aucune URL publiée.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}

function Toggle({ label, hint, checked, onChange, href }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void; href?: string }) {
  return (
    <div className="feature-row">
      <div className="feature-text">
        <div className="feature-name">
          {label}
          {href && checked && <a href={href} target="_blank" rel="noreferrer" className="meta" style={{ marginLeft: 8 }}>voir ↗</a>}
        </div>
        <p className="meta">{hint}</p>
      </div>
      <label className="switch">
        <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} />
        <span className="switch-slider" aria-hidden />
      </label>
    </div>
  );
}
