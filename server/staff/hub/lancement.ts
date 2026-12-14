/*
 * @id     staff.hub.lancement
 * @do     piloter_cycle_sessions
 * @role   service
 * @layer  domaine
 * @human  Staff, hub : construction du lancement, secrets, démarrage, arrêt, pause, interruption, tours de parole.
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

import { diffuser, notifier, traiterNotifications } from './bus';
import { relais, vivantes, versRelais } from './relais';
import { journaliser } from './evenements';
import { enVol, livrerOreilles } from './messagerie';
import { vueSession, dort, nouveauSel } from './vues';

// ───────────────────────── Lancement ─────────────────────────
export type Lancement = { cli: string; args?: string[]; env?: Record<string, string>; consigne?: string; regles?: string; reglages?: Record<string, unknown>; [k: string]: unknown };
export let construireLancement: ((profil: any, mission: string) => Lancement) | null | undefined;

export async function chargerConstructeur() {
  if (construireLancement !== undefined) return construireLancement;
  try {
    const mod: any = await import('../../../shared/roles/lancement');
    construireLancement = typeof mod.construireLancement === 'function' ? mod.construireLancement : null;
  } catch { construireLancement = null; }
  return construireLancement;
}

/** Repli minimal si le module des rôles n'est pas là : profil = { modele, effort, permission, consigne, outils }. */
export function lancementMinimal(p: any): Lancement {
  const args: string[] = [];
  if (p.modele) args.push('--model', String(p.modele));
  if (p.effort) args.push('--effort', String(p.effort));
  args.push('--permission-mode', String(p.permission || 'default'));
  if (p.outils?.autorises?.length) args.push('--allowedTools', p.outils.autorises.join(','));
  if (p.outils?.interdits?.length) args.push('--disallowedTools', p.outils.interdits.join(','));
  return { cli: p.cli || 'claude', args, env: p.env || {}, consigne: p.consigne || '' };
}

/**
 * Secrets passés aux sessions PAR L'ENVIRONNEMENT (jamais en argument ni dans la consigne) :
 * profil.secrets_env = { NOM_VAR: "/opt/staff/.secrets/fichier" }. Seuls les dossiers de secrets connus sont lus.
 */
export const DOSSIERS_SECRETS = ['/opt/staff/.secrets/', '/opt/staff/.secrets-2/'];
export function lireSecretsEnv(spec: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!spec || typeof spec !== 'object') return out;
  for (const [k, f] of Object.entries(spec as Record<string, unknown>)) {
    if (!/^[A-Z][A-Z0-9_]{1,40}$/.test(k) || typeof f !== 'string') continue;
    const chemin = path.resolve(f);
    if (!DOSSIERS_SECRETS.some((d) => chemin.startsWith(d))) continue;
    const refus = refusSecretAgent(chemin);
    if (refus) { console.error('[staff] secrets_env ignoré :', refus); continue; }
    try { out[k] = fs.readFileSync(chemin, 'utf8').trim(); } catch { /* fichier absent : variable non posée */ }
  }
  return out;
}

/** Valeurs des variables de consigne d'une session (ST-2). */
export function variablesConsigne(s: Pick<SessionRow, 'nom' | 'equipe' | 'profil_id' | 'dossier'>): VariablesConsigne {
  return { EQ_SESSION: s.nom, EQ_EQUIPE: s.equipe ?? null, EQ_ROLE: s.profil_id ?? null, EQ_DOSSIER: s.dossier };
}

/** Tour envoyé à une session reprise dont le dernier tour avait été interrompu (redémarrage, changement de profil). */
export const RELANCE = 'Ton dernier tour a été interrompu (redémarrage ou mise à jour de ton rôle). Reprends ta mission là où tu en étais : continue tes tâches ouvertes (`eq taches`) ; relis ton fichier de suivi si besoin.';

export const HUB_LOCAL = `http://127.0.0.1:${process.env.PORT || 3530}`;

/**
 * Origine d'un démarrage : `humain` (interface, l’opérateur parle), `relais` (reprise après redémarrage du relais, sans relance),
 * `auto` (tout le reste : réveil par message, scripts d'exploitation, minuteur). En mode manuel (quota), `auto` est refusé.
 */
export type Origine = 'humain' | 'relais' | 'auto';

/** Verrou de démarrage : deux démarrages simultanés d'une session n'en font qu'un (sinon le 2e réécrit le `sel` et révoque le jeton du processus lancé). */
export const demarrages = new UneSeuleEnVol<number, void>();
/** Machine du hub : le dossier d'une session de cette machine est vérifié avant le lancement. */
export const MACHINE_LOCALE = process.env.STAFF_MACHINE || 'srv';

export function demarrer(id: number, opts: { reprise?: boolean; origine?: Origine } = {}): Promise<void> {
  if (vivantes.has(id)) return Promise.resolve();
  return demarrages.executer(id, () => demarrerSansVerrou(id, opts));
}

export async function demarrerSansVerrou(id: number, opts: { reprise?: boolean; origine?: Origine }): Promise<void> {
  const s = await getSession(id);
  if (!s) throw new Error('session inconnue');
  if (vivantes.has(id)) return;
  // Dossier absent : le relais émettrait « error » sans « exit » ; on refuse ici, sans lancement (pas de boucle de reprise).
  if (s.machine === MACHINE_LOCALE && !fs.existsSync(s.dossier)) {
    await majSession(id, { etat: 'erreur', derniere_erreur: `dossier introuvable : ${s.dossier}` });
    await journaliser(id, 'erreur', { texte: `démarrage refusé : dossier introuvable (${s.dossier})` });
    diffuser('session', await vueSession(id));
    throw new Error(`dossier introuvable : ${s.dossier}`);
  }
  const manuel = estManuel(s.cli);
  if (manuel && (opts.origine ?? 'auto') === 'auto') throw new Error(`mode manuel (quota ${s.cli}) : seul l’opérateur peut démarrer ou réveiller une session`);
  // Plafond de sessions actives par machine (quotas d'abonnement) : au-delà, la session attend en pause.
  const max = Number(process.env.STAFF_MAX_SESSIONS_MACHINE || 12);
  const actives = (await listeSessions()).filter((x) => x.machine === s.machine && vivantes.has(x.id)).length;
  if (actives >= max) {
    await majSession(id, { etat: 'pause', arret_origine: 'plafond', derniere_erreur: `plafond de ${max} sessions actives atteint sur ${s.machine}` });
    throw new Error(`plafond de ${max} sessions actives atteint sur ${s.machine}`);
  }
  // Le constructeur des rôles exige un profil complet (atelier de rôles) ; un profil libre passe par le repli.
  const complet = Array.isArray(s.profil_json?.plugins) && s.profil_json?.outils && s.profil_json?.budget;
  const constructeur = complet ? await chargerConstructeur() : null;
  const l = constructeur ? constructeur(s.profil_json, s.mission) : lancementMinimal(s.profil_json);
  // Modèle interdit (fable) : refus au lancement, quel que soit le chemin (profil, arguments, environnement).
  if (MODELE_INTERDIT.test(JSON.stringify({ a: l.args ?? [], e: l.env ?? {}, m: s.profil_json?.modele ?? '', c: (l as any).model ?? '' }))) {
    await majSession(id, { etat: 'erreur', derniere_erreur: 'modèle interdit dans Staff (fable)' });
    throw new Error('modèle interdit dans Staff (fable)');
  }
  // Dossiers inscriptibles en plus (Codex) : revérifiés au lancement par chemin réel (un rôle a pu changer, un lien apparaître).
  for (const d of ((l as any).ecriture_en_plus ?? s.profil_json?.codex?.ecriture_en_plus ?? []) as string[]) {
    const refus = refusEcritureEnPlus(d, os.homedir());
    if (refus) { await majSession(id, { etat: 'erreur', derniere_erreur: refus }); throw new Error(refus); }
  }
  // Full auto : le mode plan attend une validation humaine et bloque la session -> remplacé par « default » au lancement.
  if (Array.isArray(l.args)) {
    const i = l.args.indexOf('--permission-mode');
    if (i >= 0 && l.args[i + 1] === 'plan') { l.args[i + 1] = 'default'; await journaliser(id, 'systeme', { texte: 'mode plan remplacé par « default » (incompatible avec le full auto)' }); }
  }
  // Le constructeur des rôles inclut déjà [règles communes][rôle][mission] ; le repli minimal non.
  // ST-2 : $EQ_SESSION (et EQ_EQUIPE, EQ_ROLE, EQ_DOSSIER) substitués dans la consigne et le premier tour ; jamais EQ_TOKEN.
  const vars = variablesConsigne(s);
  const consigne = substituerVariables(constructeur ? composerConsigne({ role: l.consigne }) : composerConsigne({ role: l.consigne, mission: s.mission }), vars);
  const secrets = lireSecretsEnv(s.profil_json?.secrets_env);
  const env: Record<string, string> = {
    ...(l.env || {}),
    ...secrets,
    CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1',
    EQ_HUB: HUB_LOCAL, EQ_SESSION: s.nom, EQ_TOKEN: jetonSession(s),
  };
  // Nouveau sel à chaque démarrage : les jetons des processus précédents sont révoqués.
  s.sel = nouveauSel();
  await majSession(id, { sel: s.sel });
  env.EQ_TOKEN = jetonSession(s);
  const reprise = opts.reprise || !!s.cli_session_id;
  const ok = versRelais(s.machine, {
    t: 'demarrer', id, nom: s.nom, cli: s.cli, dossier: s.dossier, args: l.args || [], env, consigne,
    noms_secrets: Object.keys(secrets),
    reglages: l.reglages || {}, reprise: reprise ? s.cli_session_id : null, codex: s.cli === 'codex' ? l : undefined, grok: s.cli === 'grok' ? l : undefined,
    // Mode manuel : aucune relance automatique (un tour interrompu attend que l’opérateur parle).
    premier: reprise
      ? (s.tour_en_cours && !manuel && !dort(s) ? `[systeme] ${RELANCE}` : null)
      : premierTour(s.mission),
    // Remote Control : chaque session Claude est pilotable depuis claude.ai/code et l'appli mobile (l’opérateur seulement).
    remote_control: s.cli === 'claude' ? `staff-${s.nom}` : null,
  });
  if (reprise && s.tour_en_cours && !manuel && !dort(s)) await journaliser(id, 'systeme', { texte: 'relance automatique : le dernier tour avait été interrompu' });
  if (!ok) { await majSession(id, { etat: 'pause', arret_origine: 'relais', derniere_erreur: `relais ${s.machine} injoignable` }); throw new Error(`relais ${s.machine} injoignable`); }
  vivantes.set(id, { occupe: false });
  await majSession(id, { etat: 'demarrage', derniere_erreur: null, arret_origine: null, arret_demande: null });
  await journaliser(id, 'systeme', { texte: reprise ? 'reprise de la session' : 'démarrage de la session' });
  diffuser('session', await vueSession(id));
  // Messages restés en file pendant l'arrêt : livrés maintenant (sauf si un envoi d'oreilles est déjà en cours, ex. réveil par les oreilles).
  if (!enVol.has(id)) {
    const apres = await getSession(id);
    if (apres) await livrerOreilles(apres).catch((e) => console.error('[staff] oreilles au démarrage', s.nom, e?.message));
  }
}

/**
 * Arrête le processus. `etat` final : pause (réveillable), arretee, budget, limite_usage.
 * `origine` : qui a décidé (humain, budget, rotation, renouvellement, veilleur, plafond, quota…), mémorisée dans `arret_origine` ;
 * le veilleur ne signale jamais un arrêt humain.
 */
export async function arreter(id: number, etat: 'pause' | 'arretee' | 'budget' | 'limite_usage', origine: OrigineArret): Promise<void> {
  const s = await getSession(id);
  if (!s) return;
  await majSession(id, { etat, sel: nouveauSel(), rc_url: null, arret_origine: origine, arret_demande: null }); // révoque le jeton d'agent du processus arrêté
  envoisEnFile.delete(id);
  versRelais(s.machine, { t: 'arreter', id });
  await journaliser(id, 'systeme', { texte: `session mise en ${etat} (${origine})` });
  diffuser('session', await vueSession(id));
}

/** Frein général : met en pause toutes les sessions vivantes (d'une équipe, ou toutes). */
export async function pauseGenerale(equipe?: string): Promise<number> {
  let n = 0;
  for (const x of await listeSessions()) {
    if (!vivantes.has(x.id) || (equipe && x.equipe !== equipe && x.projet !== equipe)) continue;
    await arreter(x.id, 'pause', 'humain'); n++;
  }
  await notifier('pause_generale', `Pause générale : ${n} session(s)${equipe ? ' de ' + equipe : ''}`);
  return n;
}

export async function interrompre(id: number): Promise<void> {
  const s = await getSession(id);
  if (s) versRelais(s.machine, { t: 'interrompre', id });
}

/**
 * Réveil d'une session dont le processus ne tourne pas (§6.5) : un message d'agent ne réveille qu'une session EN PAUSE ;
 * une session arrêtée ou jamais démarrée ne repart que sur une action humaine. Budget et limite d'usage : jamais automatiquement.
 */
export function peutReveiller(etat: string, parHumain: boolean): boolean {
  if (etat === 'pause') return true;
  return parHumain && (etat === 'arretee' || etat === 'creee');
}

/** Envoie un tour à la session (l'humain parle, ou un bloc d'oreilles). Réveille une session en pause. */
/** Image jointe à un tour : base64 (Claude) et chemin de la copie réduite (Codex). */
export interface ImageTour { media_type: string; data: string; chemin: string }

export async function envoyerTour(s: SessionRow, texte: string, messages: number[] = [], parHumain = false, images: ImageTour[] = []): Promise<boolean> {
  // Mode manuel (quota) : aucun tour automatique, même vers une session vivante ; les messages restent en file.
  if (!parHumain && estManuel(s.cli)) return false;
  if (!vivantes.has(s.id)) {
    if (!peutReveiller(s.etat, parHumain)) return false; // reste en file (staff_destinataires)
    await demarrer(s.id, { reprise: !!s.cli_session_id, origine: parHumain ? 'humain' : 'auto' });
  }
  const ok = versRelais(s.machine, { t: 'envoyer', id: s.id, texte, messages, ...(images.length ? { images } : {}) });
  // Envoyé pendant un tour (ou avant que son « tour_debut » soit traité) : l'adaptateur l'enchaînera à la fin du tour.
  if (ok) envoisEnFile.add(s.id);
  return ok;
}
/** Sessions à qui un tour a été envoyé depuis leur dernier « tour_debut » traité : l'adaptateur va enchaîner un tour (garde « hors tour »). */
export const envoisEnFile = new Set<number>();

export async function parlerHumain(id: number, texte: string, noms: string[] = []): Promise<{ ok: boolean; message: number }> {
  const s = await getSession(id);
  if (!s) throw new Error('session inconnue');
  // Réveil d'abord : si la session ne peut pas démarrer (plafond, mode manuel), rien n'est enregistré (pas de doublon au nouvel essai).
  if (!vivantes.has(id) && peutReveiller(s.etat === 'budget' || s.etat === 'limite_usage' ? 'pause' : s.etat, true)) {
    if (s.etat === 'budget' || s.etat === 'limite_usage') { await majSession(id, { etat: 'pause' }); s.etat = 'pause'; }
    await demarrer(id, { reprise: !!s.cli_session_id, origine: 'humain' });
  }
  // Images reçues (déjà rangées dans <dossier>/recus/) : relues, réduites pour le modèle, chemins donnés en complément.
  const images: ImageTour[] = [];
  const jointes: Array<{ nom: string; chemin: string; apercu: string | null }> = [];
  for (const nom of noms.slice(0, 10)) {
    const { chemin, format } = cheminRecu(s.dossier, nom);
    images.push(await imagePourModele(chemin, format));
    jointes.push({ nom, chemin, apercu: lienApercu(chemin) });
  }
  const complement = jointes.length ? `\n(${jointes.length > 1 ? 'images jointes' : 'image jointe'}, aussi sur disque : ${jointes.map((j) => `${SOUS_DOSSIER_RECUS}/${j.nom}`).join(', ')})` : '';
  texte = (texte.trim() || (jointes.length ? 'Regarde l’image jointe.' : '')) + complement;
  const r = await sqlRaw(`INSERT INTO staff_messages (de, a, objet, corps, prio) VALUES ('humain', $1, $2, $3, 'haute') RETURNING id`, [s.nom, deduireObjet(texte), texte]);
  const mid = r.rows[0].id;
  await sqlRaw(`INSERT INTO staff_destinataires (message_id, session_nom) VALUES ($1, $2)`, [mid, s.nom]);
  await journaliser(id, 'humain', { texte, ...(jointes.length ? { images: jointes } : {}) });
  await traiterNotifications(id, ['question', 'humain', 'message_en_attente']);
  if (s.etat === 'budget' || s.etat === 'limite_usage') {
    // L'humain lève le frein en parlant : il a vu la situation.
    await majSession(id, { etat: 'pause' });
    s.etat = 'pause';
  }
  const ok = await envoyerTour(s, `[humain · #${mid}] ${texte}`, [mid], true, images);
  return { ok, message: mid };
}

/**
 * Message de la plateforme (de=systeme) : information de service, sans valeur de consigne nouvelle.
 * `parHumain` : envoyé depuis l'interface. En mode manuel, un message système automatique (réveil, rotation, script) est refusé.
 */
export async function parlerSysteme(id: number, texte: string, parHumain = false): Promise<{ ok: boolean; message: number }> {
  const s = await getSession(id);
  if (!s) throw new Error('session inconnue');
  if (!parHumain && estManuel(s.cli)) throw new Error(`mode manuel (quota ${s.cli}) : message système automatique refusé`);
  texte = substituerVariables(texte, variablesConsigne(s));
  const r = await sqlRaw(`INSERT INTO staff_messages (de, a, objet, corps, prio) VALUES ('systeme', $1, $2, $3, 'haute') RETURNING id`, [s.nom, deduireObjet(texte), texte]);
  const mid = r.rows[0].id;
  await sqlRaw(`INSERT INTO staff_destinataires (message_id, session_nom) VALUES ($1, $2)`, [mid, s.nom]);
  await journaliser(id, 'systeme', { texte: `message système #${mid} : ${texte}` });
  const ok = await envoyerTour(s, `[systeme · #${mid}] ${texte}`, [mid], true);
  return { ok, message: mid };
}
