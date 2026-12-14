/*
 * @id     cmscore.routes_discovery
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « discovery ».
 */
import { Router } from 'express';
import { eq, and, desc } from 'drizzle-orm';
import { db, one } from '../db/client';
import { pages, posts, events, products, plannings, forms } from '../db/schema';
import { PUBLIC_BASE_URL } from '../env';
import { readFeatureFlags, readSeoSettings, readThemeSettings, readSiteSettings, isSitePrivate, isMembersOnly } from './settings';
import { publiclyVisible } from '../lib/visibility';

// ─────────────────────────────────────────────────────────────────────────────
// Module « seo » — découvrabilité : sitemap.xml, robots.txt, feed.xml.
//
// Ces trois fichiers sont GÉNÉRÉS à partir du contenu réellement publié et des
// modules actifs : aucune liste à tenir à jour à la main, et rien n'est exposé
// d'un module éteint. Servis à la racine du site, donc hors du middleware
// /api/public : le verrou de confidentialité est réappliqué explicitement ici.
// ─────────────────────────────────────────────────────────────────────────────

const router = Router();
const BASE = PUBLIC_BASE_URL.replace(/\/+$/, '');
const xml = (s: unknown) => String(s ?? '')
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const strip = (html: string) => String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const abs = (p: string) => (/^https?:/i.test(p) ? p : BASE + (p.startsWith('/') ? p : `/${p}`));

/** Le site est-il ouvert aux robots ? Un site verrouillé n'expose jamais son plan. */
function isDiscoverable(): boolean {
  return readSeoSettings().indexable && !isSitePrivate() && !isMembersOnly();
}

/** Date au format W3C attendu par les sitemaps (YYYY-MM-DD). */
function w3c(value: string | null | undefined): string {
  const d = value ? new Date(value.replace(' ', 'T') + (value.includes('Z') ? '' : 'Z')) : null;
  return d && !Number.isNaN(d.getTime()) ? d.toISOString().slice(0, 10) : '';
}

function rfc822(value: string | null | undefined): string {
  const d = value ? new Date(value.replace(' ', 'T') + (value.includes('Z') ? '' : 'Z')) : null;
  return (d && !Number.isNaN(d.getTime()) ? d : new Date()).toUTCString();
}

interface Entry { loc: string; lastmod?: string; priority: string; changefreq: string }

/** Construit la liste des URL indexables à partir du contenu publié et des modules actifs. */
async function collectEntries(): Promise<Entry[]> {
  const f = readFeatureFlags();
  const out: Entry[] = [];
  const push = (path: string, lastmod: string | null | undefined, priority: string, changefreq: string) =>
    out.push({ loc: BASE + path, lastmod: w3c(lastmod), priority, changefreq });

  for (const p of await db.select().from(pages).where(and(publiclyVisible(pages), eq(pages.seo_noindex, 0)))) {
    const home = p.slug === 'accueil';
    push(home ? '/' : `/${encodeURIComponent(p.slug)}`, p.updated_at, home ? '1.0' : '0.8', 'weekly');
  }

  if (f.blog) {
    push('/blog', null, '0.7', 'daily');
    for (const p of await db.select().from(posts).where(and(publiclyVisible(posts), eq(posts.seo_noindex, 0))).orderBy(desc(posts.id))) {
      push(`/blog/${encodeURIComponent(p.slug)}`, p.updated_at, '0.6', 'monthly');
    }
  }
  if (f.shop) {
    push('/shop', null, '0.9', 'daily');
    for (const p of await db.select().from(products).where(eq(products.published, 1))) {
      push(`/products/${encodeURIComponent(p.slug)}`, p.updated_at, '0.7', 'weekly');
    }
  }
  if (f.events) {
    push('/agenda', null, '0.6', 'weekly');
    for (const e of await db.select().from(events).where(eq(events.published, 1))) {
      push(`/agenda/${encodeURIComponent(e.slug)}`, e.updated_at, '0.5', 'weekly');
    }
  }
  if (f.forms) {
    for (const fo of await db.select().from(forms).where(eq(forms.published, 1))) {
      push(`/f/${encodeURIComponent(fo.slug)}`, fo.updated_at, '0.4', 'monthly');
    }
  }
  if (f.planning && await one(db.select().from(plannings).where(eq(plannings.published, 1)).limit(1))) {
    push('/planning', null, '0.5', 'weekly');
  }
  if (f.forum) push('/forum', null, '0.5', 'daily');
  return out;
}

// ===== /sitemap.xml =====
router.get('/sitemap.xml', async (_req, res, next) => {
  const seo = readSeoSettings();
  if (!readFeatureFlags().seo || !seo.sitemapEnabled || !isDiscoverable()) { next(); return; }

  const body = (await collectEntries()).map(e => [
    '  <url>',
    `    <loc>${xml(e.loc)}</loc>`,
    e.lastmod ? `    <lastmod>${e.lastmod}</lastmod>` : '',
    `    <changefreq>${e.changefreq}</changefreq>`,
    `    <priority>${e.priority}</priority>`,
    '  </url>',
  ].filter(Boolean).join('\n')).join('\n');

  res.type('application/xml').set('Cache-Control', `public, max-age=${readSiteSettings().cacheTtl}`).send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`
  );
});

// ===== /robots.txt =====
router.get('/robots.txt', async (_req, res, next) => {
  const seo = readSeoSettings();
  if (!readFeatureFlags().seo || !seo.robotsEnabled) { next(); return; }

  // Site verrouillé ou indexation refusée : on interdit tout, sans révéler la moindre URL.
  if (!isDiscoverable()) {
    res.type('text/plain').set('Cache-Control', 'no-store').send('User-agent: *\nDisallow: /\n');
    return;
  }

  const lines = [
    'User-agent: *',
    'Allow: /',
    // Zones sans intérêt pour un moteur, et qui ne doivent pas fuiter dans l'index.
    'Disallow: /admin',
    'Disallow: /api/',
    'Disallow: /account',
    'Disallow: /cart',
    'Disallow: /checkout',
    seo.extraRobots.trim(),
    '',
    seo.sitemapEnabled ? `Sitemap: ${BASE}/sitemap.xml` : '',
  ].filter(Boolean);

  res.type('text/plain').set('Cache-Control', `public, max-age=${readSiteSettings().cacheTtl}`).send(lines.join('\n') + '\n');
});

// ===== /feed.xml (RSS 2.0) =====
router.get('/feed.xml', async (_req, res, next) => {
  const f = readFeatureFlags();
  const seo = readSeoSettings();
  if (!f.seo || !seo.feedEnabled || !isDiscoverable()) { next(); return; }

  const theme = readThemeSettings();
  const brand = theme.brandName || 'Mon Site';

  // Le flux suit le blog quand il existe ; sinon il diffuse les pages, pour qu'un
  // site vitrine reste suivable (agrégateurs, veille interne) sans activer le blog.
  const items = f.blog
    ? (await db.select().from(posts).where(publiclyVisible(posts)).orderBy(desc(posts.id)).limit(seo.feedSize)
      ).map(p => ({ title: p.title, link: `${BASE}/blog/${encodeURIComponent(p.slug)}`, date: p.published_at || p.updated_at, desc: p.excerpt || strip(p.content).slice(0, 400) }))
    : (await db.select().from(pages).where(publiclyVisible(pages)).orderBy(desc(pages.updated_at)).limit(seo.feedSize)
      ).map(p => ({ title: p.title, link: `${BASE}/${encodeURIComponent(p.slug)}`, date: p.updated_at, desc: p.excerpt || strip(p.content).slice(0, 400) }));

  const body = items.map(i => [
    '    <item>',
    `      <title>${xml(i.title)}</title>`,
    `      <link>${xml(i.link)}</link>`,
    `      <guid isPermaLink="true">${xml(i.link)}</guid>`,
    `      <pubDate>${rfc822(i.date)}</pubDate>`,
    `      <description>${xml(i.desc)}</description>`,
    '    </item>',
  ].join('\n')).join('\n');

  res.type('application/rss+xml').set('Cache-Control', `public, max-age=${readSiteSettings().cacheTtl}`).send(
    `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(brand)}</title>
    <link>${xml(BASE)}</link>
    <description>${xml(seo.defaultDescription || brand)}</description>
    <language>fr-FR</language>
    <lastBuildDate>${rfc822(null)}</lastBuildDate>
    <atom:link href="${xml(BASE)}/feed.xml" rel="self" type="application/rss+xml"/>
${body}
  </channel>
</rss>
`);
});

/** Liste des URL du sitemap, exposée à l'admin pour vérifier ce qui sera indexé. */
router.get('/api/admin/seo/preview', async (req, res, next) => {
  if (!req.session?.admin) { next(); return; }
  res.json({ discoverable: isDiscoverable(), base: BASE, entries: await collectEntries(), image: abs(readSeoSettings().defaultImage || '') });
});

export default router;
