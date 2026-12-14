/*
 * @id     staff.hub.vues
 * @do     presenter_vues_quota_reveils
 * @role   service
 * @layer  domaine
 * @human  Staff, hub : vues pour l'interface, quota des abonnements, mode nuit, réveils programmés.
 */
import type { Server } from 'node:http';
import type { Response } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { sqlRaw } from '../../db/client';
import { getSession, getSessionParNom, listeSessions, majSession, type SessionRow } from '../db';
import { jetonRelais, jetonSession, masquerSecrets, verifierJetonRelais } from '../auth';
import { tokensEquivalents, etatBudget, Limiteur, type UsageTour } from '../budget';
import { extraireBouche, deduireObjet, blocOreilles, enNuit, reveilleLaNuit, PRIOS, type Prio, type MessageOreille } from '../protocole';
import { composerConsigne, premierTour, substituerVariables, type VariablesConsigne } from '../consigne';
import { attendueDans } from '../veilleur';
import { MODELE_INTERDIT } from '../../../shared/roles/profil';
import { refusEcritureEnPlus } from '../../../shared/confinement';
import os from 'node:os';
import { pousser, TYPES_POUSSES } from '../push';
import { estBoucleLocaleDirecte } from '../ops';
import { joindre } from '../pieces';
import { cheminRecu, imagePourModele, SOUS_DOSSIER_RECUS } from '../recus';
import { lienApercu } from '../apercu';
import { refusSecretAgent } from '../secrets-agents';
import { FileParCle, UneSeuleEnVol } from '../sequence';
import { validerEvenementRelais } from '../trames';
import { bornesRotation, decisionFinTour, deciderRotation, SQL_LIGNEE, type OrigineArret } from '../arrets';
import { enregistrer, estManuel, etatQuota, fenetresClaude, fenetresCodex, ligneQuota, sortirManuel, pourcentMax, type Fenetre, type Fournisseur } from '../quota';

import { diffuser, notifier } from './bus';
import { vivantes } from './relais';
import { arreter, parlerSysteme } from './lancement';
import { journaliser } from './evenements';
import { livrerOreilles } from './messagerie';

// ───────────────────────── Vues pour l'interface ─────────────────────────
export async function vueSession(id: number) {
  const s = await getSession(id);
  if (!s) return null;
  const t = Number((await sqlRaw('SELECT coalesce(sum(tokens_eq), 0)::bigint t FROM staff_usage WHERE session_id = $1', [id])).rows[0].t);
  return { ...presenter(s), tokens_total: t };
}
export function presenter(s: SessionRow) {
  const { sel: _sel, ...reste } = s;
  return { ...reste, vivante: vivantes.has(s.id), occupe: vivantes.get(s.id)?.occupe ?? false };
}
export async function vueSessions() {
  const attente = (await sqlRaw(`SELECT session_id, count(*)::int n FROM staff_permissions WHERE etat = 'attente' GROUP BY session_id`)).rows;
  const parSession = new Map(attente.map((r: any) => [r.session_id, r.n]));
  const totaux = new Map((await sqlRaw(`SELECT session_id, sum(tokens_eq)::bigint t FROM staff_usage GROUP BY session_id`)).rows.map((r: any) => [r.session_id, Number(r.t)]));
  return (await listeSessions()).map((s) => ({ ...presenter(s), permissions_en_attente: parSession.get(s.id) ?? 0, tokens_total: totaux.get(s.id) ?? 0 }));
}

// ───────────────────────── Quota des abonnements (alerte 75 %, mode manuel 90 %) ─────────────────────────
export const NOM_FOURNISSEUR: Record<string, string> = { claude: 'Claude', codex: 'Codex' };
export const nomFenetre = (w: string) => (w === 'five_hour' ? '5 h' : w === 'seven_day' ? '7 jours' : w.replace(/_/g, ' '));

/** Nouvelles mesures de quota : mémorisées, diffusées ; alerte à 75 %, mode manuel à 90 %. */
export async function traiterQuota(f: string, fenetres: Fenetre[]): Promise<void> {
  if (f !== 'claude' && f !== 'codex') return;
  const actions = await enregistrer(f, fenetres);
  diffuser('quota', etatQuota());
  const manuel = actions.find((a) => a.action === 'manuel');
  if (manuel) { await entrerManuel(f, manuel.fenetre); return; }
  for (const a of actions) {
    if (a.action !== 'alerte') continue;
    const w = a.fenetre;
    await notifier('quota_alerte', `Quota ${NOM_FOURNISSEUR[f]} à ${w.pourcent} % (fenêtre ${nomFenetre(w.fenetre)})`,
      `À ${90} %, Staff met en pause toutes les sessions ${NOM_FOURNISSEUR[f]} et passe en mode manuel.${w.reinit ? ` Réinitialisation : ${new Date(w.reinit * 1000).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })}.` : ''}`);
  }
}

/** Mode manuel : « Tout en pause » sur les sessions du fournisseur, plus de full auto ni de réveil automatique. */
export async function entrerManuel(f: Fournisseur, w: Fenetre): Promise<void> {
  let n = 0;
  for (const x of await listeSessions()) {
    if (x.cli !== f || !vivantes.has(x.id)) continue;
    await arreter(x.id, 'pause', 'quota'); n++;
    await journaliser(x.id, 'systeme', { texte: `mode manuel : quota ${NOM_FOURNISSEUR[f]} à ${w.pourcent} % (${nomFenetre(w.fenetre)})` });
  }
  await notifier('mode_manuel', `Mode manuel : quota ${NOM_FOURNISSEUR[f]} à ${w.pourcent} %`,
    `${n} session(s) ${NOM_FOURNISSEUR[f]} mises en pause. Plus de full auto (chaque action demande ton accord) ni de réveil automatique. Reviens en full auto depuis le bandeau quand tu le décides.`);
}

/** Retour en full auto, sur décision de l’opérateur SEULEMENT (route humaine). Les sessions restent en pause : à reprendre une par une. */
export async function revenirFullAuto(f: Fournisseur): Promise<{ pourcent: number }> {
  const pourcent = pourcentMax(f);
  await sortirManuel(f);
  diffuser('quota', etatQuota());
  await notifier('quota_full_auto', `${NOM_FOURNISSEUR[f]} : retour en full auto (quota à ${pourcent} %)`, 'Décision de l’opérateur. Les sessions en pause restent en pause : reprends-les depuis Staff.');
  return { pourcent };
}
export { etatQuota, ligneQuota, estManuel };

// ───────────────────────── Mode nuit ─────────────────────────
/** Sessions en nuit au dernier passage de la minuterie (pour livrer la file au réveil). */
export const dormeuses = new Set<number>();
/** La session est-elle dans sa plage de nuit (heure de Paris) ? */
export function dort(s: Pick<SessionRow, 'nuit'>): boolean { return enNuit(s.nuit, heureParis().hm); }

// ───────────────────────── Réveils programmés ─────────────────────────
export const reveilsFaits = new Set<string>();
/** Heure HH:MM et date à Paris. */
export function heureParis(d = new Date()): { hm: string; jour: string } {
  const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit', year: 'numeric', month: '2-digit', day: '2-digit', hour12: false }).formatToParts(d);
  const v = (t: string) => f.find((x) => x.type === t)?.value ?? '';
  return { hm: `${v('hour')}:${v('minute')}`, jour: `${v('year')}-${v('month')}-${v('day')}` };
}
/** Chaque minute : réveil système des sessions dont un horaire tombe maintenant (une fois par jour et par horaire). */
export function demarrerReveils(): void {
  setInterval(() => {
    void (async () => {
      const { hm, jour } = heureParis();
      let sessions: SessionRow[];
      try { sessions = await listeSessions(); } catch (e: any) { console.error('[staff] réveils :', e?.message); return; }
      // Fin de la nuit : les messages restés en file (adressés à tous, à l'équipe, au rôle) sont livrés.
      for (const s of sessions) {
        const nuit = enNuit(s.nuit, hm);
        try {
          if (dormeuses.has(s.id) && !nuit) await livrerOreilles(s);
        } catch (e: any) { console.error('[staff] fin de nuit', s.nom, ':', e?.message); }
        if (nuit) dormeuses.add(s.id); else dormeuses.delete(s.id);
      }
      for (const s of sessions) {
        if (!Array.isArray(s.reveils) || !s.reveils.includes(hm) || ['budget', 'limite_usage', 'arretee', 'erreur'].includes(s.etat)) continue;
        if (estManuel(s.cli)) continue; // mode manuel (quota) : pas de réveil programmé
        if (enNuit(s.nuit, hm)) continue; // mode nuit : pas de réveil programmé
        const cle = `${s.id}@${jour}@${hm}`;
        if (reveilsFaits.has(cle)) continue;
        reveilsFaits.add(cle);
        await parlerSysteme(s.id, `Réveil programmé (${hm}) : fais ce que ta mission prévoit à cette heure, puis retourne au repos.`).catch((e) => console.error('[staff] réveil', s.nom, ':', e?.message));
      }
    })().catch((e) => console.error('[staff] réveils :', e?.stack || e));
  }, 30_000).unref();
}

export function nouveauSel(): string { return crypto.randomBytes(12).toString('base64url'); }
