/*
 * @id     staff.hub.relais
 * @do     relier_relais_websocket
 * @role   service
 * @layer  domaine
 * @human  Staff, hub : lien WebSocket avec les relais des machines (accueil, ping, trames, sessions vivantes).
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

import { ETATS_VIVANTS, diffuser, notifier } from './bus';
import { demarrer, arreter } from './lancement';
import { traiterEvenement } from './evenements';
import { enVol, marquerLivre } from './messagerie';
import { vueSessions } from './vues';

// ───────────────────────── Lien avec les relais (WebSocket) ─────────────────────────
export const relais = new Map<string, WebSocket>();
/** Sessions dont le processus est vivant côté relais : id → occupé (tour en cours). */
export const vivantes = new Map<number, { occupe: boolean }>();

export function relaisConnectes(): string[] { return [...relais.keys()]; }
export function estVivante(id: number): boolean { return vivantes.has(id); }
/** Tour en cours côté relais (session vivante et occupée). */
export function estOccupee(id: number): boolean { return vivantes.get(id)?.occupe ?? false; }

export function versRelais(machine: string, msg: Record<string, unknown>): boolean {
  const ws = relais.get(machine);
  if (!ws || ws.readyState !== ws.OPEN) return false;
  ws.send(JSON.stringify(msg));
  return true;
}

export function attacherRelais(server: Server): void {
  jetonRelais('srv'); // crée le jeton du relais local au premier démarrage
  const wss = new WebSocketServer({ noServer: true, maxPayload: 4 * 1024 * 1024 });
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url || '/', 'http://x');
    if (url.pathname !== '/v1/relais') { socket.destroy(); return; }
    // Relais : boucle locale directe seulement (jamais via le tunnel public).
    if (!estBoucleLocaleDirecte(req.socket.remoteAddress, req.headers as Record<string, unknown>)) { socket.write('HTTP/1.1 404 Not Found\r\n\r\n'); socket.destroy(); return; }
    const machine = String(req.headers['x-staff-machine'] || '');
    const jeton = String(req.headers['x-staff-jeton'] || '');
    if (!verifierJetonRelais(machine, jeton)) { socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n'); socket.destroy(); return; }
    wss.handleUpgrade(req, socket, head, (ws) => { void accepterRelais(machine, ws); });
  });
}

/** Le relais en place répond-il au ping (≤ 3 s) ? */
export function repondAuPing(ws: WebSocket, delaiMs = 3000): Promise<boolean> {
  if (ws.readyState !== ws.OPEN) return Promise.resolve(false);
  return new Promise((ok) => {
    const t = setTimeout(() => { ws.off('pong', pong); ok(false); }, delaiMs);
    const pong = () => { clearTimeout(t); ok(true); };
    ws.once('pong', pong);
    try { ws.ping(); } catch { clearTimeout(t); ok(false); }
  });
}

/**
 * Un seul relais par machine : un second relais est REFUSÉ tant que le premier est connecté et répond au ping
 * (jamais l'ancien fermé au profit d'un inconnu muni du jeton) ; la tentative est journalisée et notifiée.
 * Un relais en place muet (connexion morte) est remplacé.
 */
export async function accepterRelais(machine: string, ws: WebSocket): Promise<void> {
  // Trames reçues pendant la vérification (le « bonjour » part dès l'ouverture) : gardées, puis traitées si le relais est accepté.
  const tampon: string[] = [];
  let accepte = false;
  const traiter = (brut: string) => {
    // Trames traitées DANS L'ORDRE, une session à la fois (sinon « fin » peut passer avant « tour_fin », deux démarrages se croisent…).
    let cle = `${machine}:*`;
    try { const m = JSON.parse(brut); if (m && m.t !== 'bonjour' && m.id !== undefined) cle = `${machine}:${Number(m.id)}`; } catch { /* trame illisible : file de la machine */ }
    void fileTrames.ajouter(cle, () => recevoirRelais(machine, brut));
  };
  ws.on('message', (data) => { const brut = String(data); if (accepte) traiter(brut); else if (tampon.length < 1000) tampon.push(brut); });
  const ancien = relais.get(machine);
  if (ancien && ancien !== ws && await repondAuPing(ancien)) {
    console.error(`[staff] second relais refusé pour ${machine} : le relais en place répond`);
    ws.close(4001, 'relais déjà connecté');
    const maintenant = Date.now();
    if (maintenant - (refusRelaisNotifie.get(machine) ?? 0) > 10 * 60_000) {
      refusRelaisNotifie.set(machine, maintenant);
      await notifier('securite', `Second relais refusé (${machine})`, 'Un relais muni du jeton de cette machine a tenté de se connecter alors que le relais en place répond. Si ce n’est pas un redémarrage de ta part, change le jeton du relais.').catch(() => undefined);
    }
    return;
  }
  if (ws.readyState !== ws.OPEN) return;
  if (ancien && ancien !== ws) ancien.terminate();
  relais.set(machine, ws);
  accepte = true;
  for (const b of tampon.splice(0)) traiter(b);
  diffuser('relais', { machines: relaisConnectes() });
  ws.on('close', () => {
    if (relais.get(machine) === ws) relais.delete(machine);
    diffuser('relais', { machines: relaisConnectes() });
  });
}
/** Dernière notification de refus d'un second relais, par machine (une toutes les 10 min au plus). */
export const refusRelaisNotifie = new Map<string, number>();

/** Files des trames reçues des relais : une par session (clé machine:id), une pour les trames de la machine (bonjour). */
export const fileTrames = new FileParCle<string>((e) => console.error('[staff] relais :', e));

export async function recevoirRelais(machine: string, brut: string): Promise<void> {
  const m = JSON.parse(brut);
  if (m.t === 'bonjour') {
    // Réconciliation : sessions vivantes selon le relais vs. selon la base.
    const annoncees = new Map<number, { occupe: boolean }>((m.sessions || []).map((s: any) => [Number(s.id), { occupe: !!s.occupe }]));
    // Sessions de CETTE machine absentes du relais : plus vivantes, et leur « en vol » d'oreilles est caduc.
    const deCetteMachine = new Set((await listeSessions()).filter((x) => x.machine === machine).map((x) => x.id));
    for (const [id] of [...vivantes]) if (deCetteMachine.has(id) && !annoncees.has(id)) { vivantes.delete(id); enVol.delete(id); }
    for (const [id, v] of annoncees) vivantes.set(id, v);
    // Processus orphelins (session supprimée de la base) : arrêtés.
    for (const [id] of annoncees) if (!(await getSession(id))) { vivantes.delete(id); versRelais(machine, { t: 'arreter', id }); }
    for (const s of await listeSessions()) {
      if (s.machine !== machine) continue;
      if (ETATS_VIVANTS.has(s.etat) && !annoncees.has(s.id)) {
        // Le relais a redémarré sans elle : reprise automatique (§6.2 retransmission).
        await demarrer(s.id, { reprise: true, origine: 'relais' }).catch((e) => console.error('[staff] reprise', s.nom, e.message));
      }
    }
    diffuser('sessions', await vueSessions());
    return;
  }
  if (m.t === 'ev') {
    const v = validerEvenementRelais(m.id, m.ev);
    if ('refus' in v) { console.error(`[staff] trame du relais ${machine} rejetée : ${v.refus}`); return; }
    return traiterEvenement(v.id, v.ev);
  }
  if (m.t === 'livre') return marquerLivre(Number(m.id), m.messages || []);
}
