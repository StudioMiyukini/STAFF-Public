/*
 * @id     cmscore.routes_settings
 * @do     prime_settings
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « settings ».
 */
import { Router } from 'express';
import type { Request, RequestHandler } from 'express';
import { hashPassword, verifyPassword } from '../lib/password';
import { z } from 'zod';
import { sql, eq } from 'drizzle-orm';
import { db, NOW_TEXT } from '../db/client';
import { settings } from '../db/schema';
import { requireAuth, isAuthed, isCustomerAuthed } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { parseBody } from '../lib/http';
import { rateLimit } from '../lib/rate-limit';
import { clearPublicCache, cacheStats } from '../lib/cache';
import { IS_PROD } from '../env';
import { FEATURES, FEATURE_KEYS, CORE_CAPABILITIES, CAPABILITY_GROUPS, PROFILES, resolveFlags, flagsForProfile, DEFAULT_THEME, DEFAULT_SITE_SETTINGS, DEFAULT_SEO_SETTINGS, type FeatureFlags, type FeatureKey, type ThemeSettings, type ThemePalette, type SiteSettings, type SeoSettings, type SecurityStatus, type SiteAccessState } from '../../shared/types';

const router = Router();
const THEME_KEY = 'theme';
const SITE_KEY = 'site';
const SEO_KEY = 'seo';
const GATE_HASH_KEY = 'site_gate_hash'; // hash bcrypt du mot de passe du site privé (jamais exposé)

// ─────────────────────────────────────────────────────────────────────────────
// Cache des reglages.
//
// La table `settings` est minuscule et ne change que depuis l'administration.
// On la charge INTEGRALEMENT en memoire au demarrage, puis a chaque ecriture.
//
// C'est ce qui permet aux accesseurs ci-dessous (`readFeatureFlags`, `readTheme
// Settings`, ...) de rester SYNCHRONES alors que PostgreSQL est asynchrone : les
// chemins chauds — en-tetes de securite, cache public, verrou de confidentialite,
// redirections, injection des metadonnees SEO dans le HTML — n'attendent jamais
// la base. Sans ce cache, chaque requete HTTP paierait plusieurs aller-retours SQL.
// ─────────────────────────────────────────────────────────────────────────────

let store = new Map<string, string>();   // toute la table, telle quelle
let featureCache: FeatureFlags | null = null;
let themeCache: ThemeSettings | null = null;
let siteCache: SiteSettings | null = null;
let seoCache: SeoSettings | null = null;

/** Vide les vues derivees ; le prochain accesseur les recalcule depuis `store`. */
function invalidateSettingsCache() { featureCache = null; themeCache = null; siteCache = null; seoCache = null; }

/** Recharge toute la table en memoire. A appeler au demarrage et apres ecriture. */
export async function primeSettings(): Promise<void> {
  const rows = await db.select().from(settings);
  store = new Map(rows.map(r => [r.key, r.value]));
  invalidateSettingsCache();
}

/** Lecture synchrone depuis le cache. */
export function readSetting(key: string): string | null {
  return store.has(key) ? store.get(key)! : null;
}

/** Ecriture immediate en base + mise a jour du cache (le cache reste la reference lue). */
export async function writeSetting(key: string, value: string): Promise<void> {
  await db.insert(settings)
    .values({ key, value })
    .onConflictDoUpdate({ target: settings.key, set: { value, updated_at: sql`${sql.raw(NOW_TEXT)}` } });
  store.set(key, value);
  invalidateSettingsCache();
}

function mergePalette(base: ThemePalette, p: any): ThemePalette {
  if (!p || typeof p !== 'object') return { ...base };
  const out = { ...base };
  for (const k of Object.keys(base) as (keyof ThemePalette)[]) {
    if (typeof p[k] === 'string') out[k] = p[k];
  }
  return out;
}

export function readThemeSettings(): ThemeSettings {
  if (themeCache) return themeCache;
  const raw = readSetting(THEME_KEY);
  if (!raw) { themeCache = structuredClone(DEFAULT_THEME); return themeCache; }
  let parsed: any;
  try { parsed = JSON.parse(raw); } catch { return structuredClone(DEFAULT_THEME); }
  const d = DEFAULT_THEME;
  const t: ThemeSettings = {
    light: mergePalette(d.light, parsed.light),
    dark: mergePalette(d.dark, parsed.dark),
    success: parsed.success || d.success,
    warning: parsed.warning || d.warning,
    danger: parsed.danger || d.danger,
    purple: parsed.purple || d.purple,
    fontBody: parsed.fontBody || d.fontBody,
    fontHeading: typeof parsed.fontHeading === 'string' ? parsed.fontHeading : d.fontHeading,
    baseFontSize: Number.isFinite(parsed.baseFontSize) ? parsed.baseFontSize : d.baseFontSize,
    headingWeight: Number.isFinite(parsed.headingWeight) ? parsed.headingWeight : d.headingWeight,
    radius: Number.isFinite(parsed.radius) ? Math.min(28, Math.max(0, parsed.radius)) : d.radius,
    brandName: typeof parsed.brandName === 'string' ? parsed.brandName : d.brandName,
    logoUrl: typeof parsed.logoUrl === 'string' ? parsed.logoUrl : d.logoUrl,
    faviconUrl: typeof parsed.faviconUrl === 'string' ? parsed.faviconUrl : d.faviconUrl,
    customCss: typeof parsed.customCss === 'string' ? parsed.customCss : d.customCss,
  };
  // Rétro-compatibilité : ancien format plat { accent, accentHover, font, radius }.
  if (typeof parsed.accent === 'string' && !parsed.light) { t.light.accent = parsed.accent; t.dark.accent = parsed.accent; }
  if (typeof parsed.accentHover === 'string' && !parsed.light) { t.light.accentHover = parsed.accentHover; t.dark.accentHover = parsed.accentHover; }
  if (typeof parsed.font === 'string' && !parsed.fontBody) t.fontBody = parsed.font;
  themeCache = t;
  return t;
}

/** Lit les réglages performance/sécurité (valeurs stockées fusionnées avec les défauts). */
export function readSiteSettings(): SiteSettings {
  if (siteCache) return siteCache;
  const raw = readSetting(SITE_KEY);
  const d = DEFAULT_SITE_SETTINGS;
  if (!raw) { siteCache = { ...d }; return siteCache; }
  let p: any;
  try { p = JSON.parse(raw); } catch { return { ...d }; }
  siteCache = {
    cacheEnabled: typeof p.cacheEnabled === 'boolean' ? p.cacheEnabled : d.cacheEnabled,
    cacheTtl: Number.isFinite(p.cacheTtl) ? Math.min(3600, Math.max(5, p.cacheTtl)) : d.cacheTtl,
    cspEnabled: typeof p.cspEnabled === 'boolean' ? p.cspEnabled : d.cspEnabled,
    hstsEnabled: typeof p.hstsEnabled === 'boolean' ? p.hstsEnabled : d.hstsEnabled,
    frameDeny: typeof p.frameDeny === 'boolean' ? p.frameDeny : d.frameDeny,
    sitePrivate: typeof p.sitePrivate === 'boolean' ? p.sitePrivate : d.sitePrivate,
    membersOnly: typeof p.membersOnly === 'boolean' ? p.membersOnly : d.membersOnly,
    revisionsKeep: Number.isFinite(p.revisionsKeep) ? Math.min(200, Math.max(1, p.revisionsKeep)) : d.revisionsKeep,
    auditKeep: Number.isFinite(p.auditKeep) ? Math.min(100000, Math.max(100, p.auditKeep)) : d.auditKeep,
  };
  return siteCache;
}

/** Lit les réglages SEO (module « seo »), fusionnés avec les défauts. */
export function readSeoSettings(): SeoSettings {
  if (seoCache) return seoCache;
  const raw = readSetting(SEO_KEY);
  const d = DEFAULT_SEO_SETTINGS;
  if (!raw) { seoCache = { ...d }; return seoCache; }
  let p: any;
  try { p = JSON.parse(raw); } catch { return { ...d }; }
  const bool = (v: unknown, fallback: boolean) => (typeof v === 'boolean' ? v : fallback);
  const str = (v: unknown, fallback: string) => (typeof v === 'string' ? v : fallback);
  seoCache = {
    sitemapEnabled: bool(p.sitemapEnabled, d.sitemapEnabled),
    robotsEnabled: bool(p.robotsEnabled, d.robotsEnabled),
    feedEnabled: bool(p.feedEnabled, d.feedEnabled),
    indexable: bool(p.indexable, d.indexable),
    defaultDescription: str(p.defaultDescription, d.defaultDescription),
    defaultImage: str(p.defaultImage, d.defaultImage),
    titleSuffix: str(p.titleSuffix, d.titleSuffix),
    verification: str(p.verification, d.verification),
    extraRobots: str(p.extraRobots, d.extraRobots),
    feedSize: Number.isFinite(p.feedSize) ? Math.min(100, Math.max(1, p.feedSize)) : d.feedSize,
  };
  return seoCache;
}

// ===== Confidentialité : verrou « site privé » (mot de passe unique partagé) =====
export function hasGatePassword(): boolean { return !!readSetting(GATE_HASH_KEY); }
const setGatePassword = (plain: string) => writeSetting(GATE_HASH_KEY, hashPassword(plain));
function verifyGatePassword(plain: string): boolean {
  const hash = readSetting(GATE_HASH_KEY);
  return !!hash && verifyPassword(plain, hash);
}
/** Le site est-il en mode privé ET un mot de passe est-il défini ? */
export function isSitePrivate(): boolean { return readSiteSettings().sitePrivate && hasGatePassword(); }
/** Le porteur de la requête a-t-il accès (admin connecté ou visiteur ayant saisi le mot de passe) ? */
export function isSiteUnlocked(req: Request): boolean { return isAuthed(req) || req.session?.siteUnlocked === true; }

// ===== Espace membres : seul l'accueil est public, le reste exige un compte connecté =====
export function isMembersOnly(): boolean { return readSiteSettings().membersOnly; }
/** Accès « membre » : admin connecté OU client connecté (compte). */
export function hasMemberAccess(req: Request): boolean { return isAuthed(req) || isCustomerAuthed(req); }
// Routes /api/public visibles de tous même en mode membres : strict nécessaire pour afficher l'accueil + l'habillage.
const MEMBERS_PUBLIC_PATHS = new Set(['/theme', '/features', '/menus', '/pages/accueil', '/events', '/plannings']);

/** Middleware monté sur /api/public : applique les deux verrous (mot de passe partagé puis espace membres). */
export const siteGate: RequestHandler = async (req, res, next) => {
  // 1) Verrou « site privé » (mot de passe unique partagé) : tout est bloqué sauf thème, features et forum.
  if (isSitePrivate() && !isSiteUnlocked(req)) {
    if (req.path === '/theme' || req.path === '/features' || req.path === '/forum' || req.path.startsWith('/forum/')) { next(); return; }
    res.status(403).json({ error: 'site_locked' });
    return;
  }
  // 2) Espace membres : seul l'accueil (et le strict nécessaire à son affichage) reste public.
  if (isMembersOnly() && !hasMemberAccess(req) && !MEMBERS_PUBLIC_PATHS.has(req.path)) {
    res.status(403).json({ error: 'members_only' });
    return;
  }
  next();
};

/** Config consommée par le middleware de cache (relue à chaud). */
export const getCacheConfig = () => { const s = readSiteSettings(); return { enabled: s.cacheEnabled, ttlMs: s.cacheTtl * 1000 }; };
/** Config consommée par le middleware d'en-têtes de sécurité (relue à chaud). */
export const getSecurityConfig = () => { const s = readSiteSettings(); return { cspEnabled: s.cspEnabled, hstsEnabled: s.hstsEnabled, frameDeny: s.frameDeny, isProd: IS_PROD }; };

const featureSettingKey = (k: FeatureKey) => `feature.${k}`;

/**
 * Lit l'état effectif des modules : valeur stockée, sinon défaut du catalogue,
 * puis clôture des dépendances (un module dont la dépendance est éteinte l'est aussi).
 */
export function readFeatureFlags(): FeatureFlags {
  if (featureCache) return featureCache;
  const flags = {} as FeatureFlags;
  for (const f of FEATURES) {
    const v = readSetting(featureSettingKey(f.key));
    flags[f.key] = v == null ? f.default : v === '1';
  }
  featureCache = resolveFlags(flags);
  return featureCache;
}

/** Écrit un lot de drapeaux (utilisé par l'admin et par l'application du manifeste). */
export async function writeFeatureFlags(flags: Partial<Record<FeatureKey, boolean>>): Promise<void> {
  for (const [key, enabled] of Object.entries(flags)) {
    if (FEATURE_KEYS.includes(key as FeatureKey)) await setFeatureFlag(key as FeatureKey, !!enabled);
  }
}

/** Middleware : bloque (404) l'accès si le module n'est pas activé. */
export function requireFeature(key: FeatureKey): RequestHandler {
  return async (_req, res, next) => {
    if (readFeatureFlags()[key]) { next(); return; }
    res.status(404).json({ error: 'Module désactivé' });
  };
}

const setFeatureFlag = (key: FeatureKey, enabled: boolean) =>
  writeSetting(featureSettingKey(key), enabled ? '1' : '0');

function featureList() {
  const flags = readFeatureFlags();
  return FEATURES.map(f => ({ ...f, enabled: flags[f.key] }));
}

// ===== Modules (admin) =====
router.get('/api/admin/features', requireAuth, async (_req, res) => {
  res.json(featureList());
});

/** Catalogue complet : noyau + modules + groupes + profils. Sert la page /admin/features
 *  et la documentation vivante (aucune liste n'est dupliquée dans le front). */
router.get('/api/admin/capabilities', requireAuth, async (_req, res) => {
  res.json({
    groups: CAPABILITY_GROUPS,
    core: CORE_CAPABILITIES,
    modules: featureList(),
    profiles: PROFILES,
  });
});

const updateSchema = z.object({
  flags: z.record(z.string(), z.boolean()),
});

router.put('/api/admin/features', requirePermission('settings.manage'), async (req, res) => {
  const data = parseBody(updateSchema, req.body);
  await writeFeatureFlags(data.flags as Partial<Record<FeatureKey, boolean>>);
  clearPublicCache(); // les réponses publiques dépendent des modules actifs
  res.json(featureList());
});

/** Applique un profil : réécrit TOUS les drapeaux d'un coup (site → cms → boutique…). */
const profileSchema = z.object({ profile: z.enum(['minimal', 'site', 'cms', 'boutique', 'webapp']) });

router.post('/api/admin/features/profile', requirePermission('settings.manage'), async (req, res) => {
  const { profile } = parseBody(profileSchema, req.body);
  await writeFeatureFlags(flagsForProfile(profile));
  await writeSetting('profile', profile);
  clearPublicCache();
  res.json(featureList());
});

// ===== Thème (admin) =====
const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const paletteSchema = z.object({
  bg: hex, surface: hex, surface2: hex, surface3: hex,
  border: hex, borderStrong: hex,
  text: hex, textSoft: hex, textMuted: hex,
  accent: hex, accentHover: hex,
});
const themeSchema = z.object({
  light: paletteSchema,
  dark: paletteSchema,
  success: hex, warning: hex, danger: hex, purple: hex,
  fontBody: z.string().min(1).max(200),
  fontHeading: z.string().max(200),
  baseFontSize: z.coerce.number().min(10).max(22),
  headingWeight: z.coerce.number().min(100).max(900),
  radius: z.coerce.number().min(0).max(28),
  brandName: z.string().max(120),
  logoUrl: z.string().max(500),
  faviconUrl: z.string().max(500),
  customCss: z.string().max(20000),
});

router.get('/api/admin/theme', requireAuth, async (_req, res) => {
  res.json(readThemeSettings());
});

router.put('/api/admin/theme', requirePermission('settings.manage'), async (req, res) => {
  const data = parseBody(themeSchema, req.body);
  await writeSetting(THEME_KEY, JSON.stringify(data));
  clearPublicCache(); // le thème est injecté dans le HTML servi aux visiteurs
  res.json(readThemeSettings());
});

// ===== SEO & découvrabilité (admin) =====
const seoSchema = z.object({
  sitemapEnabled: z.boolean(),
  robotsEnabled: z.boolean(),
  feedEnabled: z.boolean(),
  indexable: z.boolean(),
  defaultDescription: z.string().max(400),
  defaultImage: z.string().max(500),
  titleSuffix: z.string().max(120),
  verification: z.string().max(200),
  extraRobots: z.string().max(4000),
  feedSize: z.coerce.number().min(1).max(100),
});

router.get('/api/admin/seo', requireAuth, async (_req, res) => {
  res.json(readSeoSettings());
});

router.put('/api/admin/seo', requirePermission('settings.manage'), async (req, res) => {
  const data = parseBody(seoSchema, req.body);
  await writeSetting(SEO_KEY, JSON.stringify(data));
  clearPublicCache();
  res.json(readSeoSettings());
});

// ===== Performance & sécurité (admin) =====
const siteSchema = z.object({
  cacheEnabled: z.boolean(),
  cacheTtl: z.coerce.number().min(5).max(3600),
  cspEnabled: z.boolean(),
  hstsEnabled: z.boolean(),
  frameDeny: z.boolean(),
  sitePrivate: z.boolean(),
  membersOnly: z.boolean(),
  revisionsKeep: z.coerce.number().min(1).max(200),
  auditKeep: z.coerce.number().min(100).max(100000),
  sitePassword: z.string().max(200).optional(), // nouveau mot de passe (clair), facultatif
});

router.get('/api/admin/site', requireAuth, async (_req, res) => {
  res.json({ ...readSiteSettings(), hasGatePassword: hasGatePassword() });
});

router.put('/api/admin/site', requirePermission('settings.manage'), async (req, res) => {
  const { sitePassword, ...site } = parseBody(siteSchema, req.body);
  const newPassword = (sitePassword || '').trim();
  if (newPassword) await setGatePassword(newPassword);
  // Refuse d'activer le mode privé sans qu'un mot de passe existe (sinon site inaccessible).
  if (site.sitePrivate && !hasGatePassword()) {
    res.status(400).json({ error: 'Définis un mot de passe avant d’activer le mode privé.' });
    return;
  }
  await writeSetting(SITE_KEY, JSON.stringify(site)); // invalide aussi le cache settings
  clearPublicCache(); // le TTL/activation a pu changer → on repart propre
  res.json({ ...readSiteSettings(), hasGatePassword: hasGatePassword() });
});

// ===== Accès au site privé (public) =====
const gateLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: 'Trop de tentatives. Réessaie dans quelques minutes.' });
const gateState = (req: Request): SiteAccessState => ({ private: isSitePrivate(), unlocked: isSiteUnlocked(req), membersOnly: isMembersOnly(), isMember: hasMemberAccess(req) });

router.get('/api/site-access', async (req, res) => { res.json(gateState(req)); });

router.post('/api/site-access', gateLimiter, async (req, res) => {
  if (!isSitePrivate()) { res.json(gateState(req)); return; } // rien à déverrouiller
  const password = String(req.body?.password ?? '');
  if (!verifyGatePassword(password)) {
    res.status(403).json({ error: 'Mot de passe incorrect' });
    return;
  }
  // Anti-fixation : nouvel identifiant de session au déverrouillage, panier préservé.
  const keep = { cart: req.session.cart, couponCode: req.session.couponCode, shippingMethodId: req.session.shippingMethodId };
  req.session.regenerate((err) => {
    if (err) { res.status(500).json({ error: 'Erreur de session' }); return; }
    Object.assign(req.session, keep);
    req.session.siteUnlocked = true;
    req.session.save(() => res.json(gateState(req)));
  });
});

router.post('/api/site-access/logout', async (req, res) => {
  req.session.siteUnlocked = false;
  req.session.save(() => res.json(gateState(req)));
});

router.get('/api/admin/cache', requireAuth, async (_req, res) => {
  res.json(cacheStats(getCacheConfig()));
});

router.post('/api/admin/cache/clear', requirePermission('system.manage'), async (_req, res) => {
  clearPublicCache();
  res.json(cacheStats(getCacheConfig()));
});

router.get('/api/admin/security', requireAuth, async (req, res) => {
  const s = readSiteSettings();
  const status: SecurityStatus = {
    csp: s.cspEnabled,
    hsts: s.hstsEnabled && IS_PROD,
    frameDeny: s.frameDeny,
    https: req.secure || String(req.headers['x-forwarded-proto'] || '').includes('https'),
    rateLimit: true,
    sessionStore: 'SQLite (persistant)',
  };
  res.json(status);
});

// ===== Public =====
router.get('/api/public/features', async (_req, res) => {
  res.json(readFeatureFlags());
});

router.get('/api/public/theme', async (_req, res) => {
  res.json(readThemeSettings());
});

export default router;
