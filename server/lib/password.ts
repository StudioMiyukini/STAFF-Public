/*
 * @id     cmscore.lib_password
 * @do     valider_robustesse_mot_de_passe
 * @role   securite
 * @layer  outil
 * @human  Politique de mots de passe : longueur minimale, présence de lettre et de chiffre, refus des mots de passe trop courants.
 */
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { createHmac } from 'node:crypto';
import { PASSWORD_PEPPER } from '../env';

// 12 tours : recommandation courante. Les hashes hérités (10 tours) restent valides
// et sont remontés au prochain login réussi (voir needsRehash).
const ROUNDS = 12;

/**
 * Poivre (pepper) : secret GLOBAL, hors base, appliqué avant bcrypt.
 * bcrypt sale déjà chaque mot de passe (sel unique intégré au hash) ; le poivre
 * ajoute une défense en profondeur — un vol de la seule base ne suffit plus à
 * casser les mots de passe hors ligne. On passe par HMAC-SHA256 pour obtenir une
 * entrée de longueur fixe (ce qui règle aussi la limite de 72 octets de bcrypt).
 * Opt-in : sans PASSWORD_PEPPER défini, le comportement est identique à avant.
 */
function prepare(plain: string): string {
  if (!PASSWORD_PEPPER) return plain;
  return createHmac('sha256', PASSWORD_PEPPER).update(plain, 'utf8').digest('base64');
}

/** Hache un secret (mot de passe, code) avec sel bcrypt + poivre éventuel. */
export function hashPassword(plain: string): string {
  return bcrypt.hashSync(prepare(plain), ROUNDS);
}

/**
 * Vérifie un secret. Rétrocompatible : tente d'abord la forme poivrée, puis —
 * si un poivre est actif — la forme héritée (hash créé avant l'ajout du poivre),
 * pour ne verrouiller aucun compte existant. La migration se fait naturellement
 * au prochain changement de mot de passe.
 */
export function verifyPassword(plain: string, hash: string): boolean {
  return verifyStatus(plain, hash) !== 'fail';
}

/** 'ok' = forme actuelle ; 'legacy' = hash d'avant le poivre (valide, à refaire). */
function verifyStatus(plain: string, hash: string): 'ok' | 'legacy' | 'fail' {
  if (!hash) return 'fail';
  if (bcrypt.compareSync(prepare(plain), hash)) return 'ok';
  if (PASSWORD_PEPPER && bcrypt.compareSync(plain, hash)) return 'legacy';
  return 'fail';
}

/** Vrai si le hash a été produit avec moins de tours que la politique actuelle. */
export function needsRehash(hash: string): boolean {
  try { return bcrypt.getRounds(hash) < ROUNDS; } catch { return false; }
}

let dummyHash = '';
/**
 * Vérification d'identifiants à temps constant vis-à-vis de l'existence du compte :
 * sans compte (hash absent), bcrypt tourne quand même contre un hash factice.
 * À utiliser au login — `!compte || !verifyPassword(...)` court-circuite bcrypt
 * et révèle par le temps de réponse quels identifiants existent.
 */
export function checkCredentials(plain: string, hash: string | null | undefined): boolean {
  if (!hash) {
    if (!dummyHash) dummyHash = hashPassword('cms-core:compte-factice');
    verifyPassword(plain, dummyHash);
    return false;
  }
  return verifyPassword(plain, hash);
}

/**
 * Vérification de login : temps constant vis-à-vis de l'existence du compte (comme
 * checkCredentials) et signal `upgrade` quand le hash doit être refait maintenant
 * que le clair est connu — moins de tours que la politique, ou hash non poivré.
 */
export function loginCheck(plain: string, hash: string | null | undefined): { ok: boolean; upgrade: boolean } {
  if (!hash) { checkCredentials(plain, hash); return { ok: false, upgrade: false }; }
  const st = verifyStatus(plain, hash);
  if (st === 'fail') return { ok: false, upgrade: false };
  return { ok: true, upgrade: st === 'legacy' || needsRehash(hash) };
}

export const PASSWORD_MIN = 10;
const COMMON = new Set(['password', 'motdepasse', '12345678', '123456789', 'azerty123', 'qwerty123', '00000000', '11111111', 'changeme', 'iloveyou', 'admin123']);

/** Retourne le motif du refus, ou null si le mot de passe respecte la politique. */
export function passwordIssue(pw: string): string | null {
  if (!pw || pw.length < PASSWORD_MIN) return `Le mot de passe doit faire au moins ${PASSWORD_MIN} caractères.`;
  if (!/[a-zA-Z]/.test(pw) || !/[0-9]/.test(pw)) return 'Le mot de passe doit contenir au moins une lettre et un chiffre.';
  if (COMMON.has(pw.toLowerCase())) return 'Ce mot de passe est trop courant.';
  return null;
}

/** Schéma Zod réutilisable qui applique la politique. */
export const strongPassword = z.string().superRefine((pw, ctx) => {
  const issue = passwordIssue(pw);
  if (issue) ctx.addIssue({ code: z.ZodIssueCode.custom, message: issue });
});
