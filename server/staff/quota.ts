/*
 * @id     staff.quota
 * @do     suivre_quota_abonnement
 * @role   garde_fou
 * @layer  domaine
 * @human  Staff : quota des abonnements (Claude : rate_limit_event five_hour / seven_day ; Codex : rateLimits primary / secondary) — dernière valeur par fenêtre, alerte à 75 %, MODE MANUEL à 90 % (sortie par l’opérateur seulement).
 */
import { sqlRaw } from '../db/client';

export type Fournisseur = 'claude' | 'codex';
export const FOURNISSEURS: Fournisseur[] = ['claude', 'codex'];
export const SEUIL_ALERTE = 75;
export const SEUIL_MANUEL = 90;
/** Après une sortie du mode manuel au-dessus du seuil, il ne se réenclenche qu'à +5 points (ou à la fenêtre suivante). */
export const MARGE_REARMEMENT = 5;

/** Une fenêtre de quota : `pourcent` de 0 à 100, `reinit` en secondes Unix. */
export interface Fenetre { fenetre: string; pourcent: number; reinit: number | null; statut?: string | null }

const arrondi = (x: number) => Math.round(x * 10) / 10;

/**
 * `rate_limit_info` d'un `rate_limit_event` de claude (stream-json, 2.1.322) : `unifiedWindows.{five_hour,seven_day}.utilization`
 * (fraction 0–1) ; à défaut, `utilization` + `rateLimitType` au premier niveau. Pur.
 */
export function fenetresClaude(info: any): Fenetre[] {
  if (!info || typeof info !== 'object') return [];
  const out = new Map<string, Fenetre>();
  const u = info.unifiedWindows;
  if (u && typeof u === 'object') {
    for (const [nom, w] of Object.entries(u as Record<string, any>)) {
      if (!w || typeof w.utilization !== 'number') continue;
      out.set(nom, { fenetre: nom, pourcent: arrondi(w.utilization * 100), reinit: Number.isFinite(w.resetsAt) ? w.resetsAt : null, statut: w.status ?? null });
    }
  }
  if (typeof info.utilization === 'number' && typeof info.rateLimitType === 'string' && !out.has(info.rateLimitType)) {
    out.set(info.rateLimitType, { fenetre: info.rateLimitType, pourcent: arrondi(info.utilization * 100), reinit: Number.isFinite(info.resetsAt) ? info.resetsAt : null, statut: info.status ?? null });
  }
  return [...out.values()];
}

/** Nom de fenêtre d'après sa durée (minutes) : ≤ 6 h → five_hour, ≥ 6 j → seven_day. */
function nomFenetreCodex(minutes: unknown, defaut: string): string {
  const m = Number(minutes);
  if (!Number.isFinite(m) || m <= 0) return defaut;
  if (m <= 360) return 'five_hour';
  if (m >= 8640) return 'seven_day';
  return `${Math.round(m / 60)}_h`;
}

/** `rateLimits` de Codex app-server (account/rateLimits/updated) : primary et secondary, `usedPercent` 0–100. Pur. */
export function fenetresCodex(rl: any): Fenetre[] {
  if (!rl || typeof rl !== 'object') return [];
  const out: Fenetre[] = [];
  for (const [cle, defaut] of [['primary', 'five_hour'], ['secondary', 'seven_day']] as const) {
    const w = rl[cle];
    if (!w || typeof w.usedPercent !== 'number') continue;
    out.push({ fenetre: nomFenetreCodex(w.windowDurationMins, defaut), pourcent: arrondi(w.usedPercent), reinit: Number.isFinite(w.resetsAt) ? w.resetsAt : null });
  }
  return out;
}

export interface ModeManuel { actif: boolean; depuis: string | null; fenetre: string | null; pourcent: number | null }
export interface EtatFournisseur {
  fenetres: Record<string, Fenetre & { maj_le: string }>;
  manuel: ModeManuel;
  /** Sortie du mode manuel par l’opérateur : fenêtre → { pourcent, reinit } au moment de la sortie. */
  acquits: Record<string, { pourcent: number; reinit: number | null }>;
  /** Alertes 75 % déjà émises (clé fenêtre@reinit). */
  alertes: string[];
}

const etatVide = (): EtatFournisseur => ({ fenetres: {}, manuel: { actif: false, depuis: null, fenetre: null, pourcent: null }, acquits: {}, alertes: [] });
const etats: Record<Fournisseur, EtatFournisseur> = { claude: etatVide(), codex: etatVide() };

/**
 * Décision pour une nouvelle mesure d'une fenêtre (pur) :
 * - `manuel` : ≥ 90 % et pas déjà en mode manuel, sauf si l’opérateur en est sorti pour cette même fenêtre (même réinitialisation)
 *   et que la hausse depuis sa sortie reste sous la marge ;
 * - `alerte` : ≥ 75 %, une seule fois par fenêtre et par période (clé fenêtre@réinitialisation).
 */
/** Fenêtre périmée : sa date de réinitialisation est passée (la mesure ne vaut plus rien). `maintenant` en secondes Unix. Pur. */
export function fenetreExpiree(f: Pick<Fenetre, 'reinit'>, maintenant = Date.now() / 1000): boolean {
  return f.reinit != null && Number.isFinite(Number(f.reinit)) && Number(f.reinit) <= maintenant;
}

export function evaluer(e: EtatFournisseur, f: Fenetre, maintenant = Date.now() / 1000): Array<'manuel' | 'alerte'> {
  const actions: Array<'manuel' | 'alerte'> = [];
  if (fenetreExpiree(f, maintenant)) return actions; // mesure d'une fenêtre déjà réinitialisée : ignorée
  if (f.pourcent >= SEUIL_MANUEL && !e.manuel.actif) {
    const a = e.acquits[f.fenetre];
    const acquitte = a && a.reinit === f.reinit && f.pourcent < a.pourcent + MARGE_REARMEMENT;
    if (!acquitte) actions.push('manuel');
  }
  if (f.pourcent >= SEUIL_ALERTE && !e.alertes.includes(`${f.fenetre}@${f.reinit ?? ''}`)) actions.push('alerte');
  return actions;
}

export function estManuel(f: string): boolean { return !!etats[f as Fournisseur]?.manuel.actif; }
export function etatQuota(): Record<Fournisseur, { fenetres: EtatFournisseur['fenetres']; manuel: ModeManuel }> {
  return { claude: { fenetres: etats.claude.fenetres, manuel: etats.claude.manuel }, codex: { fenetres: etats.codex.fenetres, manuel: etats.codex.manuel } };
}
/** Pourcentage le plus haut parmi les fenêtres connues d'un fournisseur (pour la confirmation de sortie). */
export function pourcentMax(f: Fournisseur, maintenant = Date.now() / 1000): number {
  return Math.max(0, ...Object.values(etats[f]?.fenetres ?? {}).filter((w) => !fenetreExpiree(w, maintenant)).map((w) => Number(w.pourcent) || 0));
}

/** Ligne courte : « Claude 5 h 42 % · 7 j 61 % (mode manuel) ». */
export function ligneQuota(f: Fournisseur): string {
  const e = etats[f];
  const nom = (w: string) => (w === 'five_hour' ? '5 h' : w === 'seven_day' ? '7 j' : w.replace(/_/g, ' '));
  const fen = Object.values(e.fenetres).sort((a, b) => a.fenetre.localeCompare(b.fenetre)).map((w) => `${nom(w.fenetre)} ${w.pourcent} %`).join(' · ');
  return `${f === 'claude' ? 'Claude' : 'Codex'} ${fen || 'inconnu'}${e.manuel.actif ? ` (MODE MANUEL depuis ${e.manuel.pourcent} % ${nom(e.manuel.fenetre ?? '')})` : ''}`;
}

// ───────────────────────── Persistance ─────────────────────────
export async function initQuotaDb(): Promise<void> {
  await sqlRaw(`CREATE TABLE IF NOT EXISTS staff_quota (
    fournisseur text PRIMARY KEY,
    etat        jsonb NOT NULL DEFAULT '{}'::jsonb,
    maj_le      timestamptz NOT NULL DEFAULT now()
  )`);
  for (const r of (await sqlRaw('SELECT fournisseur, etat FROM staff_quota')).rows) {
    if (r.fournisseur in etats) etats[r.fournisseur as Fournisseur] = { ...etatVide(), ...r.etat };
  }
}
async function sauver(f: Fournisseur): Promise<void> {
  await sqlRaw(`INSERT INTO staff_quota (fournisseur, etat, maj_le) VALUES ($1, $2, now())
    ON CONFLICT (fournisseur) DO UPDATE SET etat = EXCLUDED.etat, maj_le = now()`, [f, JSON.stringify(etats[f])]);
}

/** Enregistre des mesures ; renvoie les actions à mener par le hub (une par fenêtre au plus pour « manuel »). */
export async function enregistrer(f: Fournisseur, fenetres: Fenetre[]): Promise<Array<{ action: 'manuel' | 'alerte'; fenetre: Fenetre }>> {
  const e = etats[f];
  const actions: Array<{ action: 'manuel' | 'alerte'; fenetre: Fenetre }> = [];
  const maj_le = new Date().toISOString();
  for (const w of fenetres) {
    e.fenetres[w.fenetre] = { ...w, maj_le };
    for (const a of evaluer(e, w)) {
      if (a === 'alerte') e.alertes = [...e.alertes, `${w.fenetre}@${w.reinit ?? ''}`].slice(-20);
      if (a === 'manuel') e.manuel = { actif: true, depuis: maj_le, fenetre: w.fenetre, pourcent: w.pourcent };
      actions.push({ action: a, fenetre: w });
    }
  }
  if (fenetres.length) await sauver(f);
  return actions;
}

/** Sortie du mode manuel (l’opérateur seulement) : les fenêtres actuelles sont « acquittées » jusqu'à +5 points ou la période suivante. */
export async function sortirManuel(f: Fournisseur): Promise<void> {
  const e = etats[f];
  for (const w of Object.values(e.fenetres)) e.acquits[w.fenetre] = { pourcent: w.pourcent, reinit: w.reinit };
  e.manuel = { actif: false, depuis: null, fenetre: null, pourcent: null };
  await sauver(f);
}

/** Pour les tests : remet l'état en mémoire à zéro. */
export function _reinitialiserPourTests(): void { etats.claude = etatVide(); etats.codex = etatVide(); }
