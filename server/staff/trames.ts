/*
 * @id     staff.trames
 * @do     valider_evenements_relais
 * @role   securite
 * @layer  domaine
 * @human  Staff : validation des événements reçus d'un relais — type dans une liste connue, usage et contexte bornés (ni négatif ni absurde), identifiant entier. Pur, testé.
 */

export const TYPES_EVENEMENTS = new Set(['init', 'lance', 'tour_debut', 'texte', 'outil', 'resultat_outil', 'contexte', 'usage', 'tour_fin', 'limite', 'erreur', 'fin', 'rc', 'question']);

/** Plafonds : un tour réel reste très en deçà (contexte ≤ 1 M, quelques M de cache lu au pire). */
const MAX_TOKENS_TOUR = 50_000_000;
const MAX_CONTEXTE = 10_000_000;
const MAX_COUT_USD = 1_000;

const borne = (v: unknown, max: number): number | null => {
  if (v === undefined || v === null) return 0;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
};

/** Événement validé (copie nettoyée), ou `{ refus }`. Pur. */
export function validerEvenementRelais(id: unknown, ev: unknown): { id: number; ev: Record<string, any> } | { refus: string } {
  const n = Number(id);
  if (!Number.isSafeInteger(n) || n <= 0) return { refus: 'identifiant de session invalide' };
  if (!ev || typeof ev !== 'object' || Array.isArray(ev)) return { refus: 'événement non objet' };
  const e = ev as Record<string, any>;
  if (typeof e.type !== 'string' || !TYPES_EVENEMENTS.has(e.type)) return { refus: `type inconnu : ${String(e.type).slice(0, 40)}` };
  if (e.type === 'usage') {
    const u = e.usage && typeof e.usage === 'object' ? e.usage : {};
    const usage: Record<string, number> = {};
    for (const k of ['input_tokens', 'output_tokens', 'cache_creation_input_tokens', 'cache_read_input_tokens']) {
      const v = borne(u[k], MAX_TOKENS_TOUR);
      if (v === null) return { refus: `usage.${k} hors bornes` };
      usage[k] = Math.round(v);
    }
    const cout = borne(e.cout_usd, MAX_COUT_USD);
    if (cout === null) return { refus: 'cout_usd hors bornes' };
    return { id: n, ev: { type: 'usage', usage, cout_usd: cout } };
  }
  if (e.type === 'contexte') {
    const t = borne(e.tokens, MAX_CONTEXTE);
    if (t === null) return { refus: 'contexte hors bornes' };
    return { id: n, ev: { type: 'contexte', tokens: Math.round(t) } };
  }
  return { id: n, ev: e };
}
