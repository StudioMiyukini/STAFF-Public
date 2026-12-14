/*
 * @id     staff.hub.messagerie
 * @do     acheminer_messages_et_taches
 * @role   service
 * @layer  domaine
 * @human  Staff, hub : messagerie entre agents (bouche, oreilles, accusés), tâches, cloisonnement par équipe.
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

import { diffuser, PieceResume, notifier } from './bus';
import { relais, vivantes } from './relais';
import { envoyerTour } from './lancement';
import { journaliser, dejaNotifie } from './evenements';
import { dort } from './vues';

// ───────────────────────── Messagerie (bouche, oreilles, accusés) ─────────────────────────
export const limiteur = new Limiteur();

export interface Emettre { /** Message généré par Staff (avis de tâche…) : hors quota. */ systeme?: boolean; /** Pièces jointes déjà enregistrées (staff_pieces). */ pieces?: PieceResume[]; a: string; corps: string; objet?: string; prio?: Prio; projet?: string | null; tache?: { id: string; etat: string } | string | null; repondA?: number; fil?: number; motif?: string }

/** Émet un message d'une session (ou de « humain »). Renvoie l'id. Lève une erreur lisible (`err …`) si refusé. */
export async function emettre(de: SessionRow | 'humain', e: Emettre): Promise<number> {
  const nomDe = de === 'humain' ? 'humain' : de.nom;
  let a = e.a;
  let destParReponse = '';
  let fil = e.fil ?? null;
  let tache = typeof e.tache === 'string' ? e.tache : null;
  let projet = e.projet ?? (de === 'humain' ? null : de.projet);
  if (e.repondA) {
    const orig = (await sqlRaw('SELECT * FROM staff_messages WHERE id = $1', [e.repondA])).rows[0];
    // On ne répond qu'à un message reçu (destinataire) ou envoyé par soi : pas d'accès aux fils des autres.
    const lie = orig && (de === 'humain' || orig.de === nomDe || (await sqlRaw('SELECT 1 FROM staff_destinataires WHERE message_id = $1 AND session_nom = $2', [orig.id, nomDe])).rowCount);
    if (!orig || !lie) throw new Error(`err introuvable #${e.repondA}`);
    if (orig.accuse) throw new Error('err accuse on ne répond pas à un accusé');
    if (!a) { a = orig.de; destParReponse = a; } // répondre à l'émetteur d'un message reçu est toujours permis
    fil = orig.fil ?? orig.id;
    tache = tache ?? orig.tache;
    projet = projet ?? orig.projet;
  }
  // Mise à jour de tâche par la bouche : `>> T12 fait: …` (pas de message séparé : majTache prévient le créateur).
  if (e.tache && typeof e.tache === 'object') {
    await majTache(de, Number(e.tache.id.replace(/^T/, '')), e.tache.etat as 'fait' | 'bloque' | 'note', e.corps);
    return 0;
  }
  if (!a) throw new Error('err dest destinataire manquant');
  // Noms réservés (systeme, staff…) : ce ne sont pas des sessions. Erreur renvoyée à l'agent, pas de notification à l’opérateur.
  if (a !== 'humain' && NOMS_RESERVES.has(a.toLowerCase())) {
    throw new Error(`err dest « ${a} » est réservé (ce n'est pas une session) : écris à humain (eq humain) ou à un membre de ton équipe`);
  }
  // Destinataires résolus AVANT tout enregistrement : un envoi refusé ne laisse aucun message orphelin et ne consomme pas le quota.
  // Destinataires (cloisonnés par équipe pour les agents ; l'humain écrit à qui il veut).
  const cibles: SessionRow[] = [];
  if (a === 'humain' || a === 'troupe') {
    // humain : notifié après l'enregistrement ; troupe : relevé par le site Troupe (service-troupe.ts), aucune session cible
  } else if (de === 'humain') {
    if (a === '*') cibles.push(...(await listeSessions()));
    else if (a.startsWith('@')) { const g = a.slice(1); cibles.push(...(await listeSessions()).filter((s) => s.equipe === g || s.profil_id === g)); }
    else { const s = await getSessionParNom(a); if (s && !s.archivee) cibles.push(s); }
  } else if (a === destParReponse) {
    const s = await getSessionParNom(a);
    if (s && !s.archivee) cibles.push(s);
  } else {
    cibles.push(...(await ciblesAgent(de, a, e.motif)));
  }
  // Quota anti-emballement : messages écrits par l'agent seulement (pas ceux que Staff génère, ex. avis de tâche).
  if (de !== 'humain' && !e.systeme) {
    const ko = limiteur.essayer(nomDe) || (fil ? limiteur.essayer(`${nomDe}#${fil}`) : null);
    if (ko) {
      // Une seule alerte par agent toutes les 10 min (sinon chaque message bloqué devient une notification).
      const recente = (await sqlRaw(`SELECT 1 FROM staff_notifications WHERE session_id = $1 AND type = 'emballement' AND cree_le > now() - interval '10 minutes' LIMIT 1`, [de.id])).rowCount;
      if (!recente) await notifier('emballement', `${nomDe} : plafond d'envoi (${ko}) atteint`, `message vers ${a} bloqué (d'autres peuvent suivre sans nouvelle alerte pendant 10 min)`, de.id);
      throw new Error(`err plafond ${ko} : attends un peu ou regroupe tes messages`);
    }
  }
  const prio: Prio = PRIOS.includes(e.prio as Prio) ? (e.prio as Prio) : 'normale';
  const r = await sqlRaw(`INSERT INTO staff_messages (de, a, objet, corps, prio, projet, tache, fil, repond_a, motif) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING id`,
    [nomDe, a, (e.objet || deduireObjet(e.corps)).slice(0, 80), e.corps, prio, projet, tache, fil, e.repondA ?? null, e.motif ?? null]);
  const mid: number = r.rows[0].id;
  if (!fil) await sqlRaw('UPDATE staff_messages SET fil = id WHERE id = $1', [mid]);
  if (e.pieces?.some((p) => p.id)) await sqlRaw('UPDATE staff_pieces SET message_id = $1 WHERE id = ANY($2::int[])', [mid, e.pieces.filter((p) => p.id).map((p) => p.id)]);
  if (a === 'humain') await notifier('humain', `${nomDe} → humain`, e.corps, de === 'humain' ? null : de.id, e.pieces ?? []);
  // Un message de réponse « traite » l'original pour son émetteur.
  if (e.repondA) await sqlRaw(`UPDATE staff_destinataires SET etat = 'traite', maj_le = now() WHERE message_id = $1 AND session_nom = $2`, [e.repondA, nomDe]);

  if (a !== 'humain' && a !== 'troupe' && !cibles.length) {
    await notifier('destinataire_inconnu', `Message #${mid} de ${nomDe} : « ${a} » n'existe pas`, 'Le message reste en file. Crée la session depuis Staff pour qu’il soit livré.', de === 'humain' ? null : de.id);
  }
  for (const c of cibles) {
    await sqlRaw('INSERT INTO staff_destinataires (message_id, session_nom) VALUES ($1,$2) ON CONFLICT DO NOTHING', [mid, c.nom]);
    if (prio !== 'basse') await livrerOreilles(c);
  }
  if (de !== 'humain') await journaliser(de.id, 'message', { id: mid, a, objet: deduireObjet(e.corps) });
  diffuser('message', { id: mid, de: nomDe, a });
  return mid;
}

/**
 * Service « troupe » (site Troupe de l’opérateur, service-troupe.ts) : message vers UNE session existante. Émetteur « troupe » :
 * une DONNÉE livrée par les oreilles, jamais une consigne humain (décision de l’opérateur du 6/12).
 */
export async function emettreDeTroupe(a: string, corps: string): Promise<number> {
  const s = await getSessionParNom(a);
  if (!s || s.archivee) throw new Error(`err dest ${a} introuvable`);
  const r = await sqlRaw(`INSERT INTO staff_messages (de, a, objet, corps, prio) VALUES ('troupe', $1, $2, $3, 'normale') RETURNING id`, [s.nom, deduireObjet(corps).slice(0, 80), corps]);
  const mid: number = r.rows[0].id;
  await sqlRaw('UPDATE staff_messages SET fil = id WHERE id = $1', [mid]);
  await sqlRaw('INSERT INTO staff_destinataires (message_id, session_nom) VALUES ($1,$2) ON CONFLICT DO NOTHING', [mid, s.nom]);
  await livrerOreilles(s);
  diffuser('message', { id: mid, de: 'troupe', a: s.nom });
  return mid;
}

/**
 * Erreur de bouche renvoyée à l'agent (message de « systeme », livré avec ses prochaines oreilles). Au plus une toutes les
 * 10 min par agent : un agent qui répondrait à l'erreur par une nouvelle ligne fautive ne crée pas de boucle.
 */
export const derniereErreur = new Map<number, number>();
export async function renvoyerErreur(s: SessionRow, texte: string): Promise<void> {
  const t = Date.now();
  if (t - (derniereErreur.get(s.id) ?? 0) < 10 * 60_000) return;
  derniereErreur.set(s.id, t);
  const r = await sqlRaw(`INSERT INTO staff_messages (de, a, objet, corps, prio) VALUES ('systeme', $1, $2, $3, 'normale') RETURNING id`, [s.nom, 'erreur d’envoi', texte]);
  await sqlRaw('UPDATE staff_messages SET fil = id WHERE id = $1', [r.rows[0].id]);
  await sqlRaw('INSERT INTO staff_destinataires (message_id, session_nom) VALUES ($1, $2) ON CONFLICT DO NOTHING', [r.rows[0].id, s.nom]);
}

// ───────────────────────── Tâches ─────────────────────────
/** Crée une tâche assignée à une session (ou un rôle/équipe : premier membre), la notifie par un message lié. */
export async function creerTache(de: SessionRow | 'humain', assigne: string, titre: string, budget = 0, attend: number | null = null): Promise<number> {
  const nomDe = de === 'humain' ? 'humain' : de.nom;
  const projet = de === 'humain' ? null : de.projet;
  if (de !== 'humain') {
    const c = await getSessionParNom(assigne);
    if (!c || c.archivee) throw new Error(`err introuvable ${assigne}`);
    if (equipeDe(c) !== equipeDe(de)) throw new Error(`err hors_equipe ${assigne} n'est pas dans ton équipe`);
  }
  // Dépendance (veilleur) : tâche attendue, existante seulement.
  const dep = attend ? (await sqlRaw('SELECT id FROM staff_taches WHERE id = $1', [attend])).rows[0]?.id ?? null : null;
  if (attend && !dep) throw new Error(`err introuvable T${attend}`);
  const r = await sqlRaw(`INSERT INTO staff_taches (titre, createur, assigne, projet, budget_tokens, attend) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`, [titre.slice(0, 300), nomDe, assigne, projet, budget, dep]);
  const tid: number = r.rows[0].id;
  const cible = await getSessionParNom(assigne);
  if (cible && !cible.tache_courante) await majSession(cible.id, { tache_courante: `T${tid}` });
  await emettre(de, { systeme: true, a: assigne, corps: `T${tid} assignée : ${titre}${dep ? ` (attend T${dep})` : ''}\nClos-la par la ligne \`>> T${tid} fait: <résultat>\` (ou bloque).`, tache: `T${tid}` }).catch(() => undefined);
  diffuser('tache', { id: tid });
  return tid;
}

/** Met à jour une tâche (assigné ou créateur seulement). Clore libère la tâche courante de l'assigné. */
export async function majTache(de: SessionRow | 'humain', num: number, etat: 'fait' | 'bloque' | 'note' | 'en_cours', texte: string): Promise<void> {
  const nomDe = de === 'humain' ? 'humain' : de.nom;
  const t = (await sqlRaw('SELECT * FROM staff_taches WHERE id = $1', [num])).rows[0];
  if (!t || (de !== 'humain' && t.assigne !== nomDe && t.createur !== nomDe)) throw new Error(`err introuvable T${num}`);
  const nouvel = etat === 'fait' ? 'faite' : etat === 'bloque' ? 'bloquee' : etat === 'en_cours' ? 'en_cours' : null;
  // Blocage : heure du blocage (clé d'état du veilleur) et tâche attendue lue dans le texte (« attend T30 »).
  const attendue = nouvel === 'bloquee' ? attendueDans(texte, num) : null;
  const dep = attendue ? (await sqlRaw('SELECT id FROM staff_taches WHERE id = $1', [attendue])).rows[0]?.id ?? null : null;
  await sqlRaw(`UPDATE staff_taches SET bloquee_le = CASE WHEN $2::text = 'bloquee' AND etat <> 'bloquee' THEN now() ELSE bloquee_le END,
    attend = coalesce($4::int, attend), etat = coalesce($2, etat), resultat = CASE WHEN $3 = '' THEN resultat ELSE coalesce(resultat || E'\n', '') || $3 END, maj_le = now() WHERE id = $1`, [num, nouvel, texte, dep]);
  if (nouvel === 'faite' || nouvel === 'bloquee') {
    const s = t.assigne ? await getSessionParNom(t.assigne) : undefined;
    if (s && s.tache_courante === `T${num}`) await majSession(s.id, { tache_courante: null });
    if (t.createur !== nomDe && t.createur !== 'humain') await emettre(de, { systeme: true, a: t.createur, corps: `T${num} ${nouvel} : ${texte}`.trim(), tache: `T${num}` }).catch(() => undefined);
    if (t.createur === 'humain' || nouvel === 'bloquee') await notifier('tache', `T${num} ${nouvel} (${t.assigne ?? '?'})`, `${t.titre}\n${texte}`, s?.id ?? null);
  }
  diffuser('tache', { id: num });
}

// ───────────────────────── Cloisonnement par équipe ─────────────────────────
/** Équipe d'une session (les sessions sans équipe forment un groupe à part). */
export const equipeDe = (s: Pick<SessionRow, 'equipe'>): string => s.equipe || '(sans équipe)';
export const NOMS_RESERVES = new Set(['humain', 'systeme', 'système', 'staff']);

/** Porte-parole d'une équipe : son chef de projet s'il existe, sinon sa première session. */
export async function porteParole(equipe: string): Promise<SessionRow | undefined> {
  const membres = (await listeSessions()).filter((s) => equipeDe(s) === equipe).sort((x, y) => x.id - y.id);
  return membres.find((s) => s.profil_id === 'chef-projet') ?? membres[0];
}

/**
 * Destinataires autorisés pour un agent (§14.2, audit E2) :
 * `*` = son équipe ; `@<son équipe>` = son équipe ; `@<rôle>` = les membres de son équipe ayant ce rôle ;
 * `nom` = une session de son équipe ; `@<autre équipe>` = son porte-parole seulement, et avec un motif.
 */
export async function ciblesAgent(de: SessionRow, a: string, motif?: string): Promise<SessionRow[]> {
  const eq = equipeDe(de);
  const toutes = (await listeSessions()).filter((s) => s.nom !== de.nom);
  const equipe = toutes.filter((s) => equipeDe(s) === eq);
  if (NOMS_RESERVES.has(a.toLowerCase())) throw new Error(`err dest « ${a} » est réservé`);
  if (a === '*') return equipe;
  if (a.startsWith('@')) {
    const g = a.slice(1);
    if (g === eq) return equipe;
    const parRole = equipe.filter((s) => s.profil_id === g);
    if (parRole.length) return parRole;
    if (toutes.some((s) => equipeDe(s) === g)) {
      if (!motif || motif.trim().length < 5) throw new Error(`err hors_equipe message à l'équipe ${g} : motif obligatoire (--motif "…")`);
      const pp = await porteParole(g);
      return pp ? [pp] : [];
    }
    throw new Error(`err dest aucune équipe ni rôle « ${g} » dans ton équipe`);
  }
  const s = await getSessionParNom(a);
  if (!s || s.archivee) return [];
  if (equipeDe(s) !== eq) throw new Error(`err hors_equipe ${a} n'est pas dans ton équipe : passe par @${equipeDe(s)} --motif "…"`);
  return [s];
}

/** Envoie le bloc des oreilles à une session si elle est au repos (sinon le relais le met en file). */
export const enVol = new Set<number>();
export async function livrerOreilles(s: SessionRow): Promise<void> {
  if (enVol.has(s.id) || estManuel(s.cli)) return; // mode manuel : pas de réveil par les oreilles
  const r = await sqlRaw(`SELECT m.* FROM staff_destinataires d JOIN staff_messages m ON m.id = d.message_id
    WHERE d.session_nom = $1 AND d.etat = 'emis' AND m.prio <> 'basse' AND m.de <> 'humain' ORDER BY m.id LIMIT 30`, [s.nom]);
  if (!r.rows.length) return;
  // Mode nuit : seul un message adressé nommément réveille la session ; il emporte alors aussi les autres.
  if (dort(s) && !reveilleLaNuit(s.nom, r.rows)) return;
  const bloc = blocOreilles(r.rows.map((m: any): MessageOreille => ({ id: m.id, de: m.de, objet: m.objet, corps: m.corps, prio: m.prio, projet: m.projet, tache: m.tache, resume: m.resume })));
  if (!bloc) return;
  enVol.add(s.id);
  try {
    const ok = await envoyerTour(s, bloc, r.rows.map((m: any) => m.id));
    if (!ok) {
      enVol.delete(s.id);
      if ((s.etat === 'arretee' || s.etat === 'creee') && !(await dejaNotifie(s.id, 'message_en_attente'))) {
        await notifier('message_en_attente', `Message en attente pour ${s.nom} (session ${s.etat === 'creee' ? 'jamais démarrée' : 'arrêtée'})`,
          'Les messages restent en file ; démarre ou reprends la session pour qu’elle les reçoive.', s.id);
      }
    }
  } catch { enVol.delete(s.id); }
}

export async function marquerLivre(id: number, messages: number[]): Promise<void> {
  enVol.delete(id);
  const s = await getSession(id);
  if (!s || !messages.length) return;
  await sqlRaw(`UPDATE staff_destinataires SET etat = 'livre', maj_le = now() WHERE session_nom = $1 AND message_id = ANY($2::int[]) AND etat = 'emis'`, [s.nom, messages]);
  diffuser('accuse', { session: s.nom, messages, etat: 'livre' });
}

/**
 * Veilleur : nouvel essai de livraison de la file d'une session vivante et au repos (accusé de livraison perdu, fin de nuit…).
 * Ne réveille jamais une session arrêtée ou en pause. Vrai si un essai a été fait.
 */
export async function relivrer(id: number): Promise<boolean> {
  const v = vivantes.get(id);
  if (!v || v.occupe) return false;
  const s = await getSession(id);
  if (!s || dort(s) || estManuel(s.cli)) return false;
  enVol.delete(id);
  await livrerOreilles(s);
  return true;
}

/**
 * Veilleur : message de service d'une ligne (de=systeme) à une session. Livré tout de suite si elle est vivante,
 * sinon laissé en file (jamais de réveil : une session en pause ou arrêtée le lira à sa reprise). Renvoie l'id du message.
 */
export async function messageVeilleur(s: SessionRow, texte: string, tache: number | null = null): Promise<number> {
  const r = await sqlRaw(`INSERT INTO staff_messages (de, a, objet, corps, prio, projet, tache) VALUES ('systeme', $1, $2, $3, 'normale', $4, $5) RETURNING id`,
    [s.nom, deduireObjet(texte).slice(0, 80), texte, s.projet, tache ? `T${tache}` : null]);
  const mid: number = r.rows[0].id;
  await sqlRaw('UPDATE staff_messages SET fil = id WHERE id = $1', [mid]);
  await sqlRaw('INSERT INTO staff_destinataires (message_id, session_nom) VALUES ($1, $2) ON CONFLICT DO NOTHING', [mid, s.nom]);
  if (vivantes.has(s.id) && !dort(s) && !estManuel(s.cli)) await livrerOreilles(s);
  diffuser('message', { id: mid, de: 'systeme', a: s.nom });
  return mid;
}

/** Messages en attente d'urgence (hook PostToolUse) : haute/urgente non livrés. Marque « livré ». */
export async function oreillesUrgentes(s: SessionRow): Promise<string | null> {
  const r = await sqlRaw(`SELECT m.* FROM staff_destinataires d JOIN staff_messages m ON m.id = d.message_id
    WHERE d.session_nom = $1 AND d.etat = 'emis' AND m.prio IN ('haute','urgente') AND m.de <> 'humain' ORDER BY m.id LIMIT 10`, [s.nom]);
  if (!r.rows.length) return null;
  await marquerLivre(s.id, r.rows.map((m: any) => m.id));
  return blocOreilles(r.rows);
}
