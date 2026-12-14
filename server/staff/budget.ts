/*
 * @id     staff.budget
 * @do     compter_tokens_et_freiner
 * @role   garde_fou
 * @layer  domaine
 * @human  Staff : tokens équivalents, budgets de session et plafonds anti-emballement (fenêtres glissantes). Pur, testé.
 */

/** Usage d'un tour tel que renvoyé par Claude Code (`result.usage`) ou normalisé depuis Codex. */
export interface UsageTour {
  input_tokens?: number;
  output_tokens?: number;
  cache_creation_input_tokens?: number;
  cache_read_input_tokens?: number;
}

/**
 * Tokens « équivalents » d'un tour : ce qui pèse réellement sur le quota.
 * La lecture du cache coûte environ 10 % d'un token d'entrée normal ; l'écriture
 * du cache est comptée pleinement. Arrondi à l'entier.
 */
export function tokensEquivalents(u: UsageTour): number {
  const n = (v?: number) => (Number.isFinite(v) && (v as number) > 0 ? (v as number) : 0);
  return Math.round(n(u.input_tokens) + n(u.output_tokens) + n(u.cache_creation_input_tokens) + 0.1 * n(u.cache_read_input_tokens));
}

export type EtatBudget = 'ok' | 'alerte' | 'depasse';

/** Budget : alerte à 80 %, dépassé à 100 %. Un budget nul ou absent = illimité. */
export function etatBudget(consomme: number, budget: number | null | undefined): EtatBudget {
  if (!budget || budget <= 0) return 'ok';
  if (consomme >= budget) return 'depasse';
  if (consomme >= budget * 0.8) return 'alerte';
  return 'ok';
}

/** Plafonds par fenêtre glissante (nombre d'événements). */
export interface Plafonds { minute: number; heure: number; jour: number }

// Répétition du 29/11 : 6/min bloquait un chef qui crée ses tâches et envoie ses points d'un même tour.
export const PLAFONDS_DEFAUT: Plafonds = { minute: 12, heure: 120, jour: 600 };

/**
 * Vérifie qu'un nouvel envoi à l'instant `maintenant` (ms) respecte les plafonds,
 * vu l'historique `horodatages` (ms) des envois précédents de la même clé
 * (agent, ou agent+fil). Renvoie la fenêtre dépassée, ou null si l'envoi est permis.
 */
export function plafondDepasse(horodatages: number[], maintenant: number, p: Plafonds = PLAFONDS_DEFAUT): 'minute' | 'heure' | 'jour' | null {
  const compte = (ms: number) => horodatages.filter((t) => t > maintenant - ms && t <= maintenant).length;
  if (compte(60_000) >= p.minute) return 'minute';
  if (compte(3_600_000) >= p.heure) return 'heure';
  if (compte(86_400_000) >= p.jour) return 'jour';
  return null;
}

/** Garde en mémoire, par clé, les horodatages des dernières 24 h. */
export class Limiteur {
  private hist = new Map<string, number[]>();
  constructor(private plafonds: Plafonds = PLAFONDS_DEFAUT) {}
  /** Enregistre l'envoi s'il est permis ; sinon renvoie la fenêtre dépassée sans rien enregistrer. */
  essayer(cle: string, maintenant = Date.now()): 'minute' | 'heure' | 'jour' | null {
    const h = (this.hist.get(cle) ?? []).filter((t) => t > maintenant - 86_400_000);
    const ko = plafondDepasse(h, maintenant, this.plafonds);
    if (!ko) h.push(maintenant);
    this.hist.set(cle, h);
    return ko;
  }
}
