/*
 * @id     cmscore.lib_seo
 * @do     definir_types_meta
 * @role   orchestration
 * @layer  infra
 * @human  lib serveur — module « seo ».
 */
import { eq, and } from 'drizzle-orm';
import { db, one } from '../db/client';
import { pages, posts, events } from '../db/schema';
import { readThemeSettings, readSeoSettings, readFeatureFlags } from '../routes/settings';
import { publiclyVisible } from './visibility';
import { PUBLIC_BASE_URL } from '../env';
import { jsonForScript } from './json-script';

const BASE = PUBLIC_BASE_URL.replace(/\/+$/, '');
const esc = (s: unknown) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const snippet = (html: string) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200);
const abs = (url: string) => (!url ? '' : /^https?:/i.test(url) ? url : BASE + (url.startsWith('/') ? url : `/${url}`));

export interface Meta {
  title: string; description: string; image: string; url: string; type: string;
  /** Le contenu demande explicitement a ne pas etre indexe (case « seo_noindex »). */
  noindex?: boolean;
}

/** Champs de referencement portes par une page ou un article. */
interface SeoOverrides { seo_title: string; seo_description: string; seo_image: string; seo_noindex: number }

/**
 * Applique le referencement propre au contenu par-dessus les valeurs calculees.
 *
 * Priorite : champ saisi sur la page > valeur deduite du contenu > repli global.
 * C'est ce qui permet a un redacteur d'ecrire un titre de recherche different du
 * titre affiche, sans toucher au contenu.
 */
function withOverrides(meta: Meta, row: Partial<SeoOverrides>, brand: string): Meta {
  const out = { ...meta };
  if (row.seo_title) out.title = row.seo_title.includes(brand) ? row.seo_title : `${row.seo_title} — ${brand}`;
  if (row.seo_description) out.description = row.seo_description;
  if (row.seo_image) out.image = abs(row.seo_image);
  if (row.seo_noindex) out.noindex = true;
  return out;
}

/** Résout les métadonnées (OG/SEO) d'une route publique à partir du contenu en base.
 *  Si `locked` (site privé non déverrouillé), on renvoie uniquement la marque — aucun extrait de contenu. */
export async function resolveMeta(path: string, locked = false): Promise<Meta> {
  const theme = readThemeSettings();
  const seo = readSeoSettings();
  const brand = theme.brandName || 'Mon Site';
  const base: Meta = {
    title: brand,
    // Description de repli déclarée dans /admin/seo : une page sans extrait reste correctement partagée.
    description: seo.defaultDescription,
    image: abs(seo.defaultImage || theme.faviconUrl || theme.logoUrl || ''),
    url: BASE + path,
    type: 'website',
  };
  if (locked) return { ...base, description: '' }; // rien ne doit fuiter d'un site verrouillé
  try {
    let m: RegExpMatchArray | null;
    if ((m = path.match(/^\/blog\/([^/]+)$/)) && m[1] !== 'categorie') {
      const p = await one(db.select().from(posts).where(and(eq(posts.slug, decodeURIComponent(m[1])), publiclyVisible(posts))));
      if (p) return withOverrides({ ...base, title: `${p.title} — ${brand}`, description: p.excerpt || snippet(p.content), image: abs(p.cover_url) || base.image, type: 'article' }, p, brand);
    } else if ((m = path.match(/^\/agenda\/([^/]+)$/))) {
      const ev = await one(db.select().from(events).where(and(eq(events.slug, decodeURIComponent(m[1])), eq(events.published, 1))));
      if (ev) return { ...base, title: `${ev.title} — ${brand}`, description: snippet(ev.description), image: abs(ev.image_url) || base.image, type: 'article' };
    } else if (path === '/') {
      const p = await one(db.select().from(pages).where(and(eq(pages.slug, 'accueil'), publiclyVisible(pages))));
      if (p) return withOverrides({ ...base, description: p.excerpt || snippet(p.content) }, p, brand);
    } else if (path === '/blog') {
      return { ...base, title: `Blog — ${brand}` };
    } else if ((m = path.match(/^\/([^/]+)$/))) {
      const p = await one(db.select().from(pages).where(and(eq(pages.slug, decodeURIComponent(m[1])), publiclyVisible(pages))));
      if (p) return withOverrides({ ...base, title: `${p.title} — ${brand}`, description: p.excerpt || snippet(p.content) }, p, brand);
    }
  } catch { /* défaut */ }
  return base;
}

/** Génère <title>, canonical, OpenGraph, Twitter et la vérification Search Console. */
export function metaTags(m: Meta): string {
  const seo = readSeoSettings();
  const seoOn = readFeatureFlags().seo;
  // Suffixe de marque : appliqué seulement si le titre ne le porte pas déjà
  // (resolveMeta ajoute « — marque » sur les pages de contenu).
  const suffix = seoOn && seo.titleSuffix && !m.title.includes(seo.titleSuffix) ? ` ${seo.titleSuffix}` : '';
  const t = esc(m.title + suffix), d = esc(m.description), img = esc(m.image), url = esc(m.url);
  return [
    `<title>${t}</title>`,
    // Canonique : évite que /ma-page et /pages/ma-page comptent comme deux pages.
    seoOn && `<link rel="canonical" href="${url}"/>`,
    seoOn && seo.verification && `<meta name="google-site-verification" content="${esc(seo.verification)}"/>`,
    seoOn && seo.feedEnabled && `<link rel="alternate" type="application/rss+xml" title="${esc(readThemeSettings().brandName || 'Flux')}" href="${esc(BASE)}/feed.xml"/>`,
    d && `<meta name="description" content="${d}"/>`,
    `<meta property="og:site_name" content="${esc(readThemeSettings().brandName || 'Mon Site')}"/>`,
    `<meta property="og:title" content="${t}"/>`,
    d && `<meta property="og:description" content="${d}"/>`,
    `<meta property="og:type" content="${esc(m.type)}"/>`,
    `<meta property="og:url" content="${url}"/>`,
    img && `<meta property="og:image" content="${img}"/>`,
    `<meta name="twitter:card" content="${img ? 'summary_large_image' : 'summary'}"/>`,
    `<meta name="twitter:title" content="${t}"/>`,
    d && `<meta name="twitter:description" content="${d}"/>`,
    img && `<meta name="twitter:image" content="${img}"/>`,
  ].filter(Boolean).join('\n    ');
}

/*
 * @id     cmscore.lib_seo_jsonld
 * @do     generer_donnees_structurees
 * @role   orchestration
 * @layer  infra
 * @human  Données structurées schema.org (JSON-LD) : WebSite + Organization + Article/WebPage, pour les résultats enrichis des moteurs.
 */
export function jsonLd(m: Meta): string {
  if (!readFeatureFlags().seo) return '';
  const theme = readThemeSettings();
  const brand = theme.brandName || 'Mon Site';
  const logo = abs(theme.logoUrl || theme.faviconUrl || '');
  const graph: Record<string, unknown>[] = [
    { '@type': 'WebSite', '@id': `${BASE}/#website`, name: brand, url: BASE },
    { '@type': 'Organization', '@id': `${BASE}/#org`, name: brand, url: BASE, ...(logo ? { logo } : {}) },
  ];
  if (m.type === 'article') {
    graph.push({ '@type': 'Article', headline: m.title, description: m.description, ...(m.image ? { image: m.image } : {}), url: m.url, isPartOf: { '@id': `${BASE}/#website` }, publisher: { '@id': `${BASE}/#org` } });
  } else {
    graph.push({ '@type': 'WebPage', name: m.title, description: m.description, url: m.url, isPartOf: { '@id': `${BASE}/#website` } });
  }
  const data = { '@context': 'https://schema.org', '@graph': graph };
  // Échappe < > & U+2028/2029 pour interdire toute évasion du <script>.
  return `<script type="application/ld+json">${jsonForScript(data)}</script>`;
}
