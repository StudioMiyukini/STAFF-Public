/*
 * @id     staff.arrets
 * @do     tracer_et_borner_les_arrets
 * @role   regle
 * @layer  domaine
 * @human  Staff : origine des arrêts (humain, budget, rotation, renouvellement, veilleur, plafond, quota…), garde « hors tour » à la fin d'un tour, bornes de la rotation de contexte par lignée de sessions. Pur, testé.
 */

/** Origine d'un arrêt ou d'une mise en pause, mémorisée dans `staff_sessions.arret_origine`. */
export const ORIGINES_ARRET = ['humain', 'budget', 'rotation', 'renouvellement', 'veilleur', 'plafond', 'quota', 'limite_usage', 'relais', 'processus', 'erreur'] as const;
export type OrigineArret = (typeof ORIGINES_ARRET)[number];

/** Arrêt décidé par l’opérateur (bouton, pause générale) : le veilleur n'y touche jamais. Origine inconnue (ancienne session) = humaine, par prudence. */
export function arretHumain(origine: string | null | undefined): boolean {
  return !origine || origine === 'humain';
}

/**
 * Fin de tour avec budget dépassé : arrêter, sauf si l'adaptateur a déjà enchaîné un tour (messages en file côté relais) ;
 * dans ce cas l'arrêt est différé à la fin de ce tour (« arrêt demandé »), pour ne pas couper un tour en plein travail.
 */
export function decisionFinTour(budget: 'ok' | 'alerte' | 'depasse', enchaine: boolean): 'arreter' | 'differer' | 'continuer' {
  if (budget !== 'depasse') return 'continuer';
  return enchaine ? 'differer' : 'arreter';
}

// ───────────────────────── Rotation de contexte : bornes par lignée ─────────────────────────
export interface BornesRotation { max_par_jour: number; plafond_tokens_lignee: number }
export const ROTATION_DEFAUT: BornesRotation = { max_par_jour: 6, plafond_tokens_lignee: 6_000_000 };

const entier = (v: unknown, min: number, max: number, defaut: number): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : defaut;
};

/** Bornes effectives depuis `profil.rotation` (max_par_jour 1–24, plafond_tokens_lignee ≥ 100 k ; 0 n'est pas admis : la rotation est toujours bornée). */
export function bornesRotation(rotation: unknown): BornesRotation {
  const r = (rotation && typeof rotation === 'object' ? rotation : {}) as Record<string, unknown>;
  return {
    max_par_jour: entier(r.max_par_jour, 1, 24, ROTATION_DEFAUT.max_par_jour),
    plafond_tokens_lignee: entier(r.plafond_tokens_lignee, 100_000, 100_000_000, ROTATION_DEFAUT.plafond_tokens_lignee),
  };
}

/**
 * Rotation permise ? `rotations` = heures (ms) des rotations de la lignée sur 24 h ; `tokens_lignee` = tokens équivalents
 * consommés sur 24 h par toutes les sessions du même nom (archivées `<nom>-avant-…` comprises) : le compteur ne repart pas
 * à zéro à chaque rotation.
 */
export function deciderRotation(b: BornesRotation, rotations: number[], tokensLignee: number, maintenant: number): { ok: true } | { ok: false; raison: string } {
  const jour = rotations.filter((t) => maintenant - t < 86_400_000).length;
  if (jour >= b.max_par_jour) return { ok: false, raison: `déjà ${jour} rotation(s) sur 24 h (max ${b.max_par_jour})` };
  if (tokensLignee >= b.plafond_tokens_lignee) return { ok: false, raison: `plafond de la lignée atteint (${tokensLignee} / ${b.plafond_tokens_lignee} tokens sur 24 h)` };
  return { ok: true };
}

/** Condition SQL d'une lignée : le nom lui-même, ou une archive `<nom>-avant-…` (sans LIKE : `_` et `%` sont permis dans les noms). */
export const SQL_LIGNEE = `(s.nom = $1 OR left(s.nom, length($1) + 7) = $1 || '-avant-')`;

/** Nom de base d'une session archivée par renouvellement (`<nom>-avant-AAAAMMJJhhmm`). Pur. */
export function nomDeLignee(nom: string): string {
  return nom.replace(/-avant-\d{12}$/, '');
}
