/*
 * @id     staff.hub.bus
 * @do     diffuser_etat_et_notifier
 * @role   service
 * @layer  domaine
 * @human  Staff, hub : renouvellement automatique, bus temps réel SSE vers l'interface, notifications.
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

import { relais, estOccupee } from './relais';

/** États où le processus de la session tourne côté relais. */
/** Renouvellement (contexte neuf) fourni par les routes, pour la rotation automatique (évite une dépendance circulaire). */
/** `note` : ligne de reprise courte ajoutée à la mission (renouvellement automatique du veilleur). Renvoie l'id de la session neuve. */
export type Renouveleur = (id: number, note?: string) => Promise<{ id: number } | void>;
export let renouvelerAuto: Renouveleur | null = null;
export function definirRenouvellement(f: Renouveleur): void { renouvelerAuto = f; }
/** Renouvellement automatique demandé par le veilleur (même mécanisme que la rotation de contexte). */
export async function renouvelerAutomatiquement(id: number, note: string): Promise<{ id: number } | void> {
  if (!renouvelerAuto) throw new Error('renouvellement indisponible (routes non chargées)');
  if (estOccupee(id)) throw new Error('tour en cours : renouvellement automatique reporté');
  return renouvelerAuto(id, note);
}
/** Seuil de rotation de contexte d'une session (tokens) : `rotation.seuil_contexte` du rôle (fraction de 200 k), 0,4 par défaut. */
export function seuilContexte(s: Pick<SessionRow, 'profil_json'>): number {
  return Math.round((Number(s.profil_json?.rotation?.seuil_contexte) || 0.4) * 200_000);
}

export const ETATS_VIVANTS = new Set(['demarrage', 'au_travail', 'attente', 'permission']);

// ───────────────────────── Bus temps réel vers l'interface (SSE) ─────────────────────────
export const abonnes = new Set<Response>();
export function abonnerUi(res: Response): void {
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.write(': ok\n\n');
  abonnes.add(res);
  const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
  res.on('close', () => { clearInterval(ping); abonnes.delete(res); });
}
export function diffuser(type: string, donnees: unknown): void {
  const trame = `event: ${type}\ndata: ${JSON.stringify(donnees)}\n\n`;
  for (const r of abonnes) r.write(trame);
}

// ───────────────────────── Notifications ─────────────────────────
export interface PieceResume { id: number; nom: string; type: string; legende?: string; source?: string; reseau?: { apercu?: string | null; apercu_ip?: string | null; smb: string; windows: string; smb_ip: string; windows_ip: string } | null }
export async function notifier(type: string, titre: string, corps = '', sessionId: number | null = null, pieces: PieceResume[] = []): Promise<void> {
  // Les pièces jointes figurent dans le texte poussé (noms) et dans la notification (liens dans l'interface).
  // Lien d'aperçu (Tailscale) en premier : il s'ouvre dans le navigateur ; le chemin Windows à défaut.
  const corpsPieces = pieces.length ? `${corps}\n${pieces.map((p) => `📎 ${p.reseau?.apercu ?? p.reseau?.windows ?? p.source ?? p.nom}`).join('\n')}` : corps;
  const r = await sqlRaw('INSERT INTO staff_notifications (type, titre, corps, session_id, pieces) VALUES ($1,$2,$3,$4,$5) RETURNING *', [type, masquerSecrets(titre), masquerSecrets(corpsPieces).slice(0, 2000), sessionId, JSON.stringify(pieces)]);
  diffuser('notification', r.rows[0]);
  if (TYPES_POUSSES.has(type)) void pousser(r.rows[0]);
}

/**
 * Marque comme traitées les notifications d'une session (types donnés, ou toutes). Les cartes « À toi » et le compteur
 * de la cloche ne montrent que le non traité ; tous les appareils se mettent à jour (événement `notifications_maj`).
 */
export async function traiterNotifications(sessionId: number, types?: string[]): Promise<number> {
  const r = types
    ? await sqlRaw('UPDATE staff_notifications SET lue = true WHERE session_id = $1 AND NOT lue AND type = ANY($2::text[])', [sessionId, types])
    : await sqlRaw('UPDATE staff_notifications SET lue = true WHERE session_id = $1 AND NOT lue', [sessionId]);
  if (r.rowCount) diffuser('notifications_maj', { session_id: sessionId });
  return r.rowCount ?? 0;
}
