/*
 * @id     cmscore.lib_manifest
 * @do     default_manifest
 * @role   orchestration
 * @layer  infra
 * @human  lib serveur — module « manifest ».
 */
import fs from 'node:fs';
import path from 'node:path';
import { ROOT_DIR } from '../env';
import { PROFILE_BY_KEY, flagsForProfile, resolveFlags, FEATURE_KEYS, type FeatureFlags, type FeatureKey, type ProjectManifest, type ProfileKey } from '../../shared/types';
import { readSetting, writeSetting, writeFeatureFlags, readThemeSettings, readSiteSettings } from '../routes/settings';

// ─────────────────────────────────────────────────────────────────────────────
// Manifeste de projet — cms-core.config.json
//
// Le fichier déclare CE QU'EST le projet : son identité, son profil, les modules
// qu'il active, sa marque et ses réglages d'accès. C'est la seule chose à éditer
// pour dériver un nouveau site du socle.
//
// Il est appliqué UNE FOIS, à la création de la base. Ensuite, la source de vérité
// devient l'administration : un manifeste rejoué à chaque démarrage écraserait les
// réglages faits en production. Pour le réappliquer volontairement :
//     npm run apply:manifest -- --force
// ─────────────────────────────────────────────────────────────────────────────

const MANIFEST_FILE = 'cms-core.config.json';
const MANIFEST_MARKER = 'manifest.applied';

export const DEFAULT_MANIFEST: ProjectManifest = {
  identity: { key: 'cms-core', name: 'CMS Core', tagline: '', locale: 'fr-FR' },
  profile: 'site',
  modules: {},
  branding: { brandName: 'Mon Site', accent: '#2271b1', accentDark: '#60a5fa' },
  access: { sitePrivate: false, membersOnly: false },
  runtime: { port: 3460, publicBaseUrl: 'http://localhost:3460' },
};

/** Lit et normalise le manifeste. Absent ou illisible → valeurs par défaut. */
export function readManifest(): ProjectManifest {
  const file = path.join(ROOT_DIR, MANIFEST_FILE);
  if (!fs.existsSync(file)) return structuredClone(DEFAULT_MANIFEST);
  let raw: any;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (err) {
    console.warn(`[cms-core] ${MANIFEST_FILE} illisible (${(err as Error).message}) — valeurs par défaut appliquées.`);
    return structuredClone(DEFAULT_MANIFEST);
  }
  const d = DEFAULT_MANIFEST;
  const profile: ProfileKey = PROFILE_BY_KEY[raw?.profile as ProfileKey] ? raw.profile : d.profile;

  // Seules les clés de module connues sont retenues : une clé obsolète dans un
  // manifeste ancien est ignorée plutôt que de faire échouer le démarrage.
  const modules: Partial<Record<FeatureKey, boolean>> = {};
  for (const [k, v] of Object.entries(raw?.modules ?? {})) {
    if (FEATURE_KEYS.includes(k as FeatureKey) && typeof v === 'boolean') modules[k as FeatureKey] = v;
  }

  return {
    identity: { ...d.identity, ...(raw?.identity ?? {}) },
    profile,
    modules,
    branding: { ...d.branding, ...(raw?.branding ?? {}) },
    access: { ...d.access, ...(raw?.access ?? {}) },
    runtime: { ...d.runtime, ...(raw?.runtime ?? {}) },
  };
}

/** Drapeaux résultant du manifeste : profil, puis surcharges explicites, puis dépendances. */
export function manifestFlags(m: ProjectManifest): FeatureFlags {
  return resolveFlags({ ...flagsForProfile(m.profile), ...m.modules } as FeatureFlags);
}

/**
 * Applique le manifeste à la base : modules, marque et réglages d'accès.
 *
 * Sans `force`, l'opération est ignorée dès qu'elle a déjà eu lieu (marqueur en
 * base) — c'est ce qui protège les réglages faits en production d'un redémarrage.
 * Retourne un compte rendu, ou null si rien n'a été fait.
 */
export async function applyManifest(options: { force?: boolean } = {}): Promise<{ profile: ProfileKey; modules: string[]; brandName: string } | null> {
  const applied = readSetting(MANIFEST_MARKER);
  if (applied && !options.force) return null;

  const m = readManifest();
  const flags = manifestFlags(m);
  await writeFeatureFlags(flags);

  // Marque : nom + accents clair/sombre, sans écraser le reste du thème.
  const theme = readThemeSettings();
  theme.brandName = m.branding.brandName || theme.brandName;
  if (m.branding.accent) theme.light.accent = m.branding.accent;
  if (m.branding.accentDark) theme.dark.accent = m.branding.accentDark;
  await writeSetting('theme', JSON.stringify(theme));

  // Accès : le profil pose un défaut (une application web est privée par nature),
  // le manifeste tranche en dernier ressort.
  const profileAccess = PROFILE_BY_KEY[m.profile]?.access ?? {};
  const site = readSiteSettings();
  await writeSetting('site', JSON.stringify({
    ...site,
    sitePrivate: m.access.sitePrivate ?? profileAccess.sitePrivate ?? site.sitePrivate,
    membersOnly: m.access.membersOnly ?? profileAccess.membersOnly ?? site.membersOnly,
  }));

  await writeSetting('profile', m.profile);
  await writeSetting(MANIFEST_MARKER, new Date().toISOString());

  return {
    profile: m.profile,
    modules: FEATURE_KEYS.filter(k => flags[k]),
    brandName: m.branding.brandName,
  };
}
