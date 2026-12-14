/*
 * @id     cmscore
 * @do     demarrer_cms
 * @role   orchestration
 * @layer  infra
 * @human  Socle CMS-CORE : point d'entrée du serveur, racine du projet.
 */
import express from 'express';
import session from 'express-session';
import path from 'node:path';
import fs from 'node:fs';
import { PORT, SESSION_SECRET, SESSION_COOKIE_NAME, IS_PROD, SERVE_STATIC, COOKIE_SECURE, ADMIN_USER, UPLOADS_DIR, ROOT_DIR } from './env';
import './db/client';
import authRouter from './routes/auth';
import healthRouter from './routes/health';
import wishlistRouter from './routes/wishlist';
import deadlinksRouter, { logDeadLinks } from './routes/deadlinks';
import downloadRouter, { gateUploads } from './routes/download';
import systemRouter, { maintenanceGate } from './routes/system';
import releasesRouter from './routes/releases';
import contentRouter from './routes/content';
import workflowRouter from './routes/workflow';
import marketplaceRouter from './routes/marketplace';
import dashboardRouter from './routes/dashboard';
import pagesRouter from './routes/pages';
import menusRouter from './routes/menus';
import productsRouter from './routes/products';
import ordersRouter from './routes/orders';
import couponsRouter from './routes/coupons';
import shippingRouter from './routes/shipping';
import quoteFormsRouter from './routes/quote-forms';
import publicRouter from './routes/public';
import cartRouter from './routes/cart';
import customerRouter from './routes/customer';
import stripeRouter from './routes/stripe';
import settingsRouter from './routes/settings';
import mediaRouter from './routes/media';
import formsRouter from './routes/forms';
import eventsRouter from './routes/events';
import emailRouter from './routes/email';
import newsletterRouter from './routes/newsletter';
import postsRouter from './routes/posts';
import commentsRouter from './routes/comments';
import searchRouter from './routes/search';
import notesRouter from './routes/notes';
import planningsRouter from './routes/plannings';
import forumRouter from './routes/forum';
import backupRouter from './routes/backup';
import discoveryRouter from './routes/discovery';
import redirectsRouter from './routes/redirects';
import revisionsRouter from './routes/revisions';
import usersRouter from './routes/users';
import auditRouter from './routes/audit';
import staffRouter from './staff/routes';
import { initStaffDb } from './staff/db';
import { initQuotaDb } from './staff/quota';
import { initPushDb } from './staff/push';
import { initGardeDb, gardeModifTotp } from './staff/garde-connexion';
import { initInterditsDb } from './staff/interdits';
import { verifierTunnel } from './staff/ops';
import { initPiecesDb } from './staff/pieces';
import { attacherRelais, demarrerReveils } from './staff/hub';
import { demarrerEcritureEtat } from './staff/etat';
import { demarrerVeilleur } from './staff/veille';
import { initRolesDb } from './roles/db';
import rolesRouter from './roles/routes';
import { PgSessionStore } from './lib/session-store';
import { errorHandler } from './lib/http';
import { resolveMeta, metaTags, jsonLd } from './lib/seo';
import { securityHeaders, csrfGuard } from './lib/security';
import { publicCache, cacheBustOnWrite } from './lib/cache';
import { applyRedirects, primeRedirects } from './lib/redirects';
import { publiclyVisible } from './lib/visibility';
import { initDb } from './db/client';
import { auditWrites } from './lib/audit';
import { applyManifest, readManifest } from './lib/manifest';
import { getCacheConfig, getSecurityConfig, siteGate, isSitePrivate, isSiteUnlocked, isMembersOnly, hasMemberAccess, readThemeSettings, readFeatureFlags, readSeoSettings, primeSettings } from './routes/settings';
import { db, one } from './db/client';
import { menu_items, pages } from './db/schema';
import { eq, and, asc } from 'drizzle-orm';

// Données de page exposées au public (sans builder_json) — doit refléter PAGE_PUBLIC_COLS de routes/public.ts.
const PAGE_BOOT_COLS = { id: pages.id, title: pages.title, slug: pages.slug, content: pages.content, excerpt: pages.excerpt, published: pages.published, updated_at: pages.updated_at };
const RESERVED_SLUGS = new Set(['shop', 'cart', 'checkout', 'account', 'devis', 'blog', 'agenda', 'forum', 'recherche', 'admin', 'products', 'f', 'planning', 'uploads', 'assets', 'api']);
/** Slug de page CMS correspondant à un chemin (/, /pages/x, /x), ou null si route réservée. */
function pageSlugForPath(p: string): string | null {
  if (p === '/') return 'accueil';
  let m = p.match(/^\/pages\/([^/]+)$/);
  if (m) return decodeURIComponent(m[1]);
  m = p.match(/^\/([^/]+)\/?$/);
  if (m && !RESERVED_SLUGS.has(m[1])) return decodeURIComponent(m[1]);
  return null;
}

const CLIENT_DIR = path.resolve(ROOT_DIR, 'client');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist/client');

async function createServer() {
  // ── Amorçage, dans cet ordre strict ─────────────────────────────────────────
  // 1. Le schéma doit exister avant toute lecture.
  await initDb();
  await initStaffDb();
  await initQuotaDb(); // quota des abonnements et mode manuel (rechargé au démarrage)
  await initPushDb();
  await initGardeDb();
  await initInterditsDb();
  await initPiecesDb();
  await initRolesDb(); // profils de rôle (staff_profils), amorcés depuis roles/*.json
  // 2. Les réglages sont chargés en mémoire : tout le reste (en-têtes de sécurité,
  //    verrou de confidentialité, drapeaux de modules) les lit de façon SYNCHRONE.
  await primeSettings();
  // 3. Le manifeste ne s'applique qu'à la première ouverture de la base : il pose
  //    le profil, les modules, la marque et les réglages d'accès du projet.
  //    Ensuite, c'est l'administration qui fait foi.
  const applied = await applyManifest();
  if (applied) {
    console.log(`[cms-core] manifeste appliqué — profil « ${applied.profile} », modules : ${applied.modules.join(', ') || 'aucun'}`);
    await primeSettings(); // relit ce que le manifeste vient d'écrire
  }
  // 4. Table de redirections en mémoire (le middleware doit rester synchrone).
  await primeRedirects();

  const app = express();
  app.disable('x-powered-by'); // Staff (B8) : ne pas annoncer Express
  app.set('trust proxy', 1); // derrière le tunnel Cloudflare : nécessaire pour cookie Secure + req.ip
  app.use(verifierTunnel); // Staff : IP réelle crue seulement avec l'en-tête secret posé par Cloudflare

  // En-têtes de sécurité (CSP/HSTS configurables depuis l'admin, relus à chaud).
  app.use(securityHeaders(() => ({ ...getSecurityConfig(), frameDeny: true }))); // Staff (B8) : jamais dans un cadre (frame-ancestors 'none')

  // Redirections 301/302 : avant tout le reste, pour qu'une ancienne URL n'atteigne
  // jamais le routeur applicatif (ni le cache, ni le fallback SPA).
  app.use(applyRedirects);

  app.use('/api/stripe/webhook', express.raw({ type: '*/*', limit: '1mb' })); // signature Stripe : corps brut, avant tout parser JSON
  app.use('/api/admin/media', express.json({ limit: '16mb' })); // uploads base64 (avant le parser global 4mb)
  app.use('/api/customer/cloud', express.json({ limit: '32mb' })); // fichiers cloud base64 (≈ 24 Mo de fichier)
  app.use(express.json({ limit: '4mb' }));
  app.use(express.urlencoded({ extended: true, limit: '4mb' }));

  const sessionStore = new PgSessionStore();
  setInterval(() => sessionStore.prune(), 60 * 60 * 1000).unref(); // purge horaire des sessions expirées
  app.use(session({
    store: sessionStore,
    secret: SESSION_SECRET,
    name: SESSION_COOKIE_NAME, // pas « connect.sid » : ne trahit pas la pile
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', secure: COOKIE_SECURE, maxAge: 1000 * 60 * 60 * 8 },
  }));

  // CSRF : refuse les écritures venues d'une autre origine (défense en profondeur sur SameSite=Lax).
  app.use('/api', csrfGuard);

  app.use(maintenanceGate); // mode maintenance : page 503 au public, admin/auth restent ouverts

  // Cache : vide le cache public après toute écriture admin réussie ; sert les GET publics depuis la RAM.
  app.use(logDeadLinks);
  app.use('/api', cacheBustOnWrite());
  // Confidentialité : si le site est privé, bloque le contenu public avant le cache (réponses verrouillées non mises en cache).
  app.use('/api/public', siteGate);
  // Le panier et la commande sont autant « publics » que /api/public : sans ce montage,
  // un visiteur non déverrouillé pourrait encore remplir un panier et passer commande
  // sur un site privé (les identifiants produits sont des entiers devinables).
  app.use(['/api/cart', '/api/checkout'], siteGate);
  app.use('/api/public', publicCache(getCacheConfig));

  // Traçabilité : une seule ligne couvre toutes les écritures d'administration,
  // présentes comme futures (module « audit »).
  app.use('/api/admin', auditWrites);

  // ===== API routes =====
  app.use(healthRouter);
  app.use('/api/auth/2fa', gardeModifTotp); // Staff (M2) : modifier le TOTP passe par la garde Staff + notification
  app.use(staffRouter); // Staff : /api/staff (humain + TOTP) et /v1 (agents)
  app.use(rolesRouter); // Staff : /api/roles (atelier de rôles)
  app.use(wishlistRouter);
  app.use(downloadRouter);
  app.use(deadlinksRouter);
  app.use(releasesRouter);
  app.use(contentRouter);
  app.use(workflowRouter);
  app.use(marketplaceRouter);
  app.use(authRouter);
  app.use(settingsRouter);
  app.use(dashboardRouter);
  app.use(pagesRouter);
  app.use(menusRouter);
  app.use(productsRouter);
  app.use(ordersRouter);
  app.use(couponsRouter);
  app.use(shippingRouter);
  app.use(quoteFormsRouter);
  app.use(publicRouter);
  app.use(cartRouter);
  app.use(customerRouter);
  app.use(stripeRouter);
  app.use(mediaRouter);
  app.use(formsRouter);
  app.use(eventsRouter);
  app.use(emailRouter);
  app.use(newsletterRouter);
  app.use(postsRouter);
  app.use(commentsRouter);
  app.use(searchRouter);
  app.use(notesRouter);
  app.use(planningsRouter);
  app.use(forumRouter);
  app.use(backupRouter);
  app.use(discoveryRouter);   // /sitemap.xml, /robots.txt, /feed.xml
  app.use(redirectsRouter);
  app.use(revisionsRouter);
  app.use(usersRouter);
  app.use(auditRouter);
  app.use(systemRouter);

  // Fichiers uploadés (servis en dev et prod). Défense en profondeur : aucun fichier servi
  // depuis /uploads ne doit pouvoir exécuter de script s'il est ouvert directement (SVG/HTML).
  app.use('/uploads', gateUploads, express.static(UPLOADS_DIR, {
    maxAge: '7d', fallthrough: true,
    setHeaders: (res) => {
      res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  }));

  // 404 JSON pour les routes API inconnues (avant le fallback SPA qui renvoie du HTML).
  app.use('/api', async (_req, res) => { res.status(404).json({ error: 'Endpoint introuvable' }); });

  // ===== Static / SPA =====
  // Servi en prod, ou en local dès que SERVE_STATIC=1 (hébergement HTTP hors-ligne).
  // En dev pur (SERVE_STATIC non activé), Vite tourne sur 5173 et proxy les /api/* vers Express.
  if (SERVE_STATIC) {
    if (!fs.existsSync(DIST_DIR)) {
      console.warn(`[webcms] dist/client manquant — lance "npm run build" pour générer le front.`);
    } else {
      // Assets hashés (immutables) : cache long. index:false → '/' passe au fallback (injection OG).
      app.use(express.static(DIST_DIR, { index: false, maxAge: '30d', immutable: true }));
      // Fallback SPA : on injecte les balises OG/SEO selon la route (pour les crawlers sociaux).
      // Lu à chaque requête (fichier minuscule) : après un rebuild front, le nouvel index.html
      // — qui référence les nouveaux chunks hashés — est servi sans redémarrer le serveur.
      const indexHtml = () => fs.readFileSync(path.join(DIST_DIR, 'index.html'), 'utf8');
      app.use(async (req, res) => {
        // Le forum reste public même en mode (mot de passe) privé → ni verrou ni noindex pour ses pages.
        const onForum = req.path === '/forum' || req.path.startsWith('/forum/');
        const slug = pageSlugForPath(req.path);
        // Verrou mot de passe partagé : tout est verrouillé sauf le forum.
        const passwordLocked = isSitePrivate() && !isSiteUnlocked(req) && !onForum;
        // Espace membres : tout est verrouillé sauf l'accueil (le visiteur non connecté ne voit que la home).
        const membersLocked = isMembersOnly() && !hasMemberAccess(req) && slug !== 'accueil';
        // Verrouillé = on ne divulgue aucun extrait de contenu (OG/SEO) et on interdit l'indexation.
        const locked = passwordLocked || membersLocked;
        const meta = await resolveMeta(req.path, locked);
        // Non indexable si verrouillé, si l'indexation est refusée dans /admin/seo
        // (une préproduction reste hors des moteurs sans configuration serveur),
        // ou si le contenu lui-même porte la case « ne pas indexer ».
        const noindex = locked || !readSeoSettings().indexable || !!meta.noindex;
        const robots = noindex ? '\n    <meta name="robots" content="noindex,nofollow"/>' : '';
        // Données initiales injectées dans le HTML → le 1er rendu ne fait aucun aller-retour API
        // (thème/features/accès toujours ; menus + contenu de page seulement si non verrouillé).
        const boot: Record<string, unknown> = {
          theme: readThemeSettings(),
          features: readFeatureFlags(),
          site: { private: isSitePrivate(), unlocked: isSiteUnlocked(req), membersOnly: isMembersOnly(), isMember: hasMemberAccess(req) },
        };
        if (!locked) {
          boot.menus = await db.select().from(menu_items).orderBy(asc(menu_items.sort_order), asc(menu_items.id));
          if (slug) {
            const pg = await one(db.select(PAGE_BOOT_COLS).from(pages).where(and(eq(pages.slug, slug), publiclyVisible(pages))));
            if (pg) boot.page = { slug, data: pg };
          }
        }
        const bootJson = JSON.stringify(boot).replace(/</g, '\\u003c');
        const bootTag = `\n    <script type="application/json" id="__boot">${bootJson}</script>`;
        const html = indexHtml().replace(/<title>.*?<\/title>/i, '').replace('</head>', `    ${metaTags(meta)}${jsonLd(meta)}${robots}${bootTag}\n  </head>`);
        res.setHeader('Cache-Control', 'no-cache'); // l'HTML doit toujours être revalidé (déploiements)
        res.type('html').send(html);
      });
    }
  } else {
    app.get('/', async (_req, res) => {
      res.type('html').send(`<!doctype html><meta charset="utf-8"><title>CMS dev</title><body style="font-family:system-ui;padding:40px;max-width:560px;margin:0 auto"><h1>CMS — dev mode</h1><p>L'API tourne ici (port ${PORT}). Le front Vite est sur <a href="http://localhost:5173">http://localhost:5173</a>.</p><p>Lance <code>npm run dev</code> pour démarrer les deux ensemble, ou <code>npm run build</code> + <code>npm start</code> pour servir tout depuis Express.</p></body>`);
    });
  }

  // Middleware d'erreur terminal (réponses JSON homogènes).
  app.use(errorHandler);

  // Staff pilote des sessions qui agissent sur la machine : écoute locale seulement (accès public par le tunnel).
  const server = app.listen(Number(PORT), process.env.HOST || '127.0.0.1', () => {
    const manifest = readManifest();
    const active = Object.entries(readFeatureFlags()).filter(([, on]) => on).map(([k]) => k);
    console.log(`[cms-core] ${manifest.identity.name} — http://localhost:${PORT}`);
    console.log(`[cms-core] mode : ${IS_PROD ? 'production' : 'développement'} · profil : ${manifest.profile}`);
    console.log(`[cms-core] modules actifs : ${active.join(', ') || 'aucun (noyau seul)'}`);
    console.log(`[cms-core] compte d'administration : ${ADMIN_USER}`);
  });
  attacherRelais(server); // WebSocket /v1/relais
  demarrerEcritureEtat(); // /opt/staff/espace/etat/<équipe>.md toutes les 10 min
  demarrerReveils(); // réveils système à heure fixe (champ reveils des sessions)
  demarrerVeilleur(); // veilleur : blocages, relances graduées, battement (sans LLM)
}

// Filet : une promesse rejetée sans gestionnaire (réveil, relais, veilleur) est journalisée au lieu d'arrêter le hub.
process.on('unhandledRejection', (e: any) => console.error('[staff] promesse rejetée non traitée :', e?.stack || e));

createServer().catch((err) => {
  console.error('[webcms] fatal:', err);
  process.exit(1);
});
