/*
 * @id     staff.hub.evenements
 * @do     traiter_evenements_sessions
 * @role   service
 * @layer  domaine
 * @human  Staff, hub : journal et traitement des événements normalisés (rotation de contexte, budget).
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

import { renouvelerAuto, seuilContexte, ETATS_VIVANTS, diffuser, PieceResume, notifier } from './bus';
import { relais, vivantes, versRelais } from './relais';
import { arreter, envoisEnFile, parlerSysteme } from './lancement';
import { emettre, renvoyerErreur, enVol, livrerOreilles } from './messagerie';
import { vueSession, traiterQuota, dort } from './vues';

// ───────────────────────── Événements normalisés ─────────────────────────
export const MAX_TEXTE_EV = 20_000;
export async function journaliser(id: number, type: string, donnees: Record<string, unknown>): Promise<void> {
  let json = masquerSecrets(JSON.stringify(donnees));
  if (json.length > MAX_TEXTE_EV) json = JSON.stringify({ ...donnees, texte: undefined, extrait: masquerSecrets(String((donnees as any).texte ?? (donnees as any).extrait ?? '')).slice(0, 4000) + ' […tronqué]' });
  const r = await sqlRaw('INSERT INTO staff_evenements (session_id, type, donnees) VALUES ($1,$2,$3) RETURNING id, ts', [id, type, json]);
  diffuser('ev', { session_id: id, id: r.rows[0].id, ts: r.rows[0].ts, type, donnees: JSON.parse(json) });
}

export async function traiterEvenement(id: number, ev: any): Promise<void> {
  const s = await getSession(id);
  if (!s) {
    // Événement d'une session qui n'existe plus : on arrête le processus orphelin.
    if (ev?.type !== 'fin') for (const m of relais.keys()) versRelais(m, { t: 'arreter', id });
    vivantes.delete(id);
    return;
  }
  switch (ev.type) {
    case 'init':
      if (ev.cli_session_id && ev.cli_session_id !== s.cli_session_id) await majSession(id, { cli_session_id: ev.cli_session_id });
      await majSession(id, { etat: vivantes.get(id)?.occupe ? 'au_travail' : 'attente' });
      break;
    case 'lance':
      if (s.etat === 'demarrage') await majSession(id, { etat: 'attente' });
      break;
    case 'tour_debut':
      envoisEnFile.delete(id);
      vivantes.set(id, { occupe: true });
      await majSession(id, { etat: 'au_travail', tour_en_cours: true });
      break;
    case 'texte':
      await journaliser(id, 'texte', { texte: ev.texte });
      for (const e of extraireBouche(String(ev.texte || ''))) {
        // [[voir:<chemin>]] dans une ligne adressée : le fichier est joint (copie figée), le marqueur devient « 📎 nom ».
        const pieces: PieceResume[] = [];
        let corps = e.texte;
        for (const m of [...e.texte.matchAll(/\[\[voir:([^\]]+)\]\]/g)].slice(0, 5)) {
          try {
            const p = await joindre(s.id, s.dossier, m[1].trim());
            pieces.push(p); corps = corps.replace(m[0], `📎 ${p.nom}`);
            await journaliser(id, 'piece', { id: p.id, nom: p.nom, type: p.type, legende: p.legende, source: p.source, reseau: p.reseau });
          } catch (err: any) { corps = corps.replace(m[0], `(pièce refusée : ${m[1].trim()})`); await journaliser(id, 'systeme', { texte: `pièce jointe refusée (${m[1].trim()}) : ${err.message}` }); }
        }
        await emettre(s, { a: e.dest.replace(/^#\d+$/, ''), corps, repondA: e.repondA, tache: e.tache, pieces }).catch(async (err) => {
          await journaliser(id, 'systeme', { texte: `bouche refusée (${e.dest}) : ${err.message}` });
          await renvoyerErreur(s, `ta ligne « >> ${e.dest}: » n'a pas été envoyée : ${String(err.message).replace(/^err\s+/, '')}`);
        });
      }
      break;
    case 'outil':
      await journaliser(id, 'outil', { nom: ev.nom, resume: ev.resume });
      break;
    case 'resultat_outil':
      if (ev.erreur) await journaliser(id, 'resultat_outil', { erreur: true, extrait: String(ev.extrait || '').slice(0, 600) });
      break;
    case 'contexte': {
      const t = Number(ev.tokens) || 0;
      await majSession(id, { contexte_tokens: t });
      // Rotation de contexte (§14.2) : pour l'instant une alerte ; l'humain met en pause et relance avec un résumé.
      const seuil = Math.round((Number(s.profil_json?.rotation?.seuil_contexte) || 0.75) * 200_000);
      if (t >= seuil && Number(s.contexte_tokens) < seuil) {
        await notifier('contexte', `${s.nom} : contexte à ${Math.round(t / 1000)} k tokens`, `Seuil de rotation (${Math.round(seuil / 1000)} k) atteint : chaque tour coûte plus cher. Envisage une pause puis une nouvelle session amorcée par un résumé.`, id);
      }
      break;
    }
    case 'usage': {
      const u: UsageTour = ev.usage || {};
      const eq = tokensEquivalents(u);
      await sqlRaw('INSERT INTO staff_usage (session_id, input_tokens, output_tokens, cache_creation, cache_read, tokens_eq, cout_usd) VALUES ($1,$2,$3,$4,$5,$6,$7)',
        [id, u.input_tokens || 0, u.output_tokens || 0, u.cache_creation_input_tokens || 0, u.cache_read_input_tokens || 0, eq, Number(ev.cout_usd) || 0]);
      await sqlRaw('UPDATE staff_sessions SET tokens_eq = tokens_eq + $2, cout_usd = cout_usd + $3, maj_le = now() WHERE id = $1', [id, eq, Number(ev.cout_usd) || 0]);
      if (s.tache_courante) {
        const t = (await sqlRaw('UPDATE staff_taches SET tokens_eq = tokens_eq + $2 WHERE id = $1 RETURNING id, titre, tokens_eq, budget_tokens', [Number(String(s.tache_courante).replace(/^T/, '')) || 0, eq])).rows[0];
        if (t && t.budget_tokens > 0 && t.tokens_eq >= t.budget_tokens && t.tokens_eq - eq < t.budget_tokens) {
          await notifier('budget_tache', `T${t.id} a dépassé son budget (${s.nom})`, `${t.titre} : ${t.tokens_eq} / ${t.budget_tokens} tokens`, id);
        }
      }
      break;
    }
    case 'tour_fin': {
      vivantes.set(id, { occupe: false });
      await majSession(id, { tour_en_cours: false });
      await journaliser(id, 'tour_fin', { erreur: !!ev.erreur, duree_ms: ev.duree_ms, sous_type: ev.sous_type });
      const apres = await getSession(id);
      if (!apres) break;
      const b = etatBudget(Number(apres.tokens_eq), Number(apres.budget_tokens));
      // Garde « hors tour » : l'adaptateur a peut-être déjà enchaîné un tour (messages en file) ; on ne le coupe pas en plein travail.
      const enchaine = ev.enchaine === true || envoisEnFile.has(id);
      const decision = decisionFinTour(b, enchaine);
      if (decision === 'differer') {
        if (apres.arret_demande !== 'budget') {
          await majSession(id, { arret_demande: 'budget' });
          await journaliser(id, 'systeme', { texte: 'budget atteint : arrêt demandé, appliqué à la fin du tour déjà enchaîné' });
        }
        break;
      }
      if (decision === 'arreter') {
        await arreter(id, 'budget', 'budget');
        await notifier('budget', `${s.nom} : budget atteint, session en pause`, `${apres.tokens_eq} / ${apres.budget_tokens} tokens équivalents. Parle-lui ou relève le budget pour reprendre.`, id);
        break;
      }
      if (apres.arret_demande) await majSession(id, { arret_demande: null }); // budget relevé entre-temps
      if (b === 'alerte' && !(await dejaNotifie(id, 'budget_alerte'))) await notifier('budget_alerte', `${s.nom} : 80 % du budget`, `${apres.tokens_eq} / ${apres.budget_tokens}`, id);
      if (ev.erreur) await notifier('erreur', `${s.nom} : tour en erreur`, String(ev.resultat || ev.sous_type || '').slice(0, 500), id);
      await majSession(id, { etat: 'attente' });
      // Rotation automatique de contexte : passation écrite dans le fichier de suivi, puis session neuve au tour suivant.
      const seuil = seuilContexte(apres);
      if (apres.suivi && renouvelerAuto && Number(apres.contexte_tokens) >= seuil && !estManuel(apres.cli) && !dort(apres)) {
        // Échec : rotation_etat remis à null, sinon chaque fin de tour retente (boucle). Tour enchaîné entre-temps : on garde
        // la passation, la rotation se fera à la fin de ce tour (jamais au milieu).
        const echecRotation = async (e: any) => {
          if (/tour en cours/.test(String(e?.message || e))) { await journaliser(id, 'systeme', { texte: 'rotation reportée : un tour a été enchaîné, elle se fera à sa fin' }).catch(() => undefined); return; }
          await majSession(id, { rotation_etat: null }).catch(() => undefined);
          await notifier('erreur', `${s.nom} : rotation impossible`, String(e?.message || e), id).catch(() => undefined);
        };
        // Bornes de la rotation (H3) : au plus N par jour et plafond de tokens sur la LIGNÉE (archives comprises, 24 h).
        const borne = await rotationPermise(apres);
        if (!borne.ok) {
          if (apres.rotation_etat !== 'bornee') {
            await majSession(id, { rotation_etat: 'bornee' });
            await journalVeilleRotation(apres, 'rotation_refusee', borne.raison);
            await notifier('rotation', `${s.nom} : rotation de contexte refusée`, `${borne.raison}. La session continue avec son contexte actuel ; renouvelle-la à la main si besoin.`, id);
          }
          await livrerOreilles(apres);
          break;
        }
        if (enchaine) break; // la passation (ou la rotation) attend la fin du tour enchaîné
        if (apres.rotation_etat === 'passation') {
          await journalVeilleRotation(apres, 'rotation', `contexte ${Math.round(Number(apres.contexte_tokens) / 1000)} k`);
          await notifier('rotation', `${s.nom} : rotation de contexte (${Math.round(Number(apres.contexte_tokens) / 1000)} k)`, `Passation écrite dans ${apres.suivi} ; session neuve qui reprend depuis ce fichier.`, id);
          // Sans attendre : le renouvellement attend la « fin » de CETTE session, traitée après cette trame (file par session).
          void renouvelerAuto(id).catch(echecRotation);
          break;
        }
        await majSession(id, { rotation_etat: 'passation' });
        try {
          await parlerSysteme(id, `Ton contexte atteint ${Math.round(Number(apres.contexte_tokens) / 1000)} k tokens (seuil ${Math.round(seuil / 1000)} k). Écris maintenant ta passation dans ${apres.suivi} (court : fait, en cours, prochain pas, décisions), puis termine ton tour : une session neuve reprendra depuis ce fichier.`);
        } catch (e) { await echecRotation(e); }
        break;
      }
      await livrerOreilles(apres);
      break;
    }
    case 'limite': {
      const fenetres = s.cli === 'codex' ? fenetresCodex(ev.codex) : fenetresClaude(ev.brut);
      if (fenetres.length) await traiterQuota(s.cli, fenetres);
      if (ev.statut && !['allowed', 'allowed_warning'].includes(ev.statut)) {
        await arreter(id, 'limite_usage', 'limite_usage');
        await notifier('limite_usage', `${s.nom} : limite d'usage de l'abonnement`, `statut ${ev.statut}, réinitialisation ${ev.reinit ? new Date(ev.reinit * 1000).toLocaleString('fr-FR') : 'inconnue'}`, id);
      } else if (ev.statut === 'allowed_warning' && !fenetres.length && !(await dejaNotifie(id, 'limite_alerte'))) {
        await notifier('limite_alerte', `Abonnement proche de sa limite (${s.nom})`, JSON.stringify(ev).slice(0, 300), id);
      }
      break;
    }
    case 'erreur':
      await majSession(id, { derniere_erreur: String(ev.message || '').slice(0, 1000) });
      await journaliser(id, 'erreur', { texte: ev.message });
      break;
    case 'fin': {
      vivantes.delete(id);
      envoisEnFile.delete(id);
      enVol.delete(id); // le processus est mort : un bloc d'oreilles non accusé redevient livrable
      await majSession(id, { rc_url: null });
      const apres = await getSession(id);
      if (apres && ETATS_VIVANTS.has(apres.etat)) {
        await majSession(id, { etat: ev.code === 0 ? 'pause' : 'erreur', arret_origine: ev.code === 0 ? 'processus' : 'erreur', arret_demande: null });
        if (ev.code !== 0) await notifier('erreur', `${s.nom} : processus arrêté (code ${ev.code})`, String(ev.stderr || '').slice(-800), id);
      }
      await journaliser(id, 'systeme', { texte: `processus terminé (code ${ev.code})` });
      break;
    }
    case 'rc':
      // Remote Control : l'adresse claude.ai/code de la session (l’opérateur seulement) ; les autres états ne sont pas journalisés.
      if (ev.etat === 'active' && ev.url) {
        await majSession(id, { rc_url: String(ev.url).slice(0, 300) });
        await journaliser(id, 'systeme', { texte: `Remote Control actif : ${ev.url}` });
      } else if (ev.etat === 'erreur' || ev.etat === 'failed') {
        await majSession(id, { rc_url: null });
        await journaliser(id, 'erreur', { texte: `Remote Control indisponible${ev.erreur ? ' : ' + String(ev.erreur).slice(0, 300) : ''}` });
      }
      break;
    case 'question':
      await journaliser(id, 'question', { texte: ev.texte });
      await notifier('question', `${s.nom} pose une question`, String(ev.texte || '').slice(0, 500), id);
      break;
    default:
      await journaliser(id, ev.type || 'inconnu', ev);
  }
  diffuser('session', await vueSession(id));
}

/** Rotation de contexte permise pour cette lignée (même nom, archives comprises) ? Bornes : `profil.rotation`. */
export async function rotationPermise(s: SessionRow): Promise<{ ok: true } | { ok: false; raison: string }> {
  const rot = (await sqlRaw(`SELECT cree_le FROM staff_veille WHERE action = 'rotation' AND session_nom = $1 AND cree_le > now() - interval '24 hours'`, [s.nom])).rows
    .map((r: any) => new Date(r.cree_le).getTime());
  const tokens = Number((await sqlRaw(`SELECT coalesce(sum(u.tokens_eq), 0)::bigint t FROM staff_usage u JOIN staff_sessions s ON s.id = u.session_id
    WHERE ${SQL_LIGNEE} AND u.ts > now() - interval '24 hours'`, [s.nom])).rows[0]?.t ?? 0);
  return deciderRotation(bornesRotation(s.profil_json?.rotation), rot, tokens, Date.now());
}
/** Journal des rotations dans `staff_veille` (niveau 5) : compte des rotations par lignée, refus des bornes. */
export async function journalVeilleRotation(s: SessionRow, action: 'rotation' | 'rotation_refusee', texte: string): Promise<void> {
  await sqlRaw(`INSERT INTO staff_veille (equipe, session_nom, cle, niveau, action, cible, texte) VALUES ($1,$2,$3,5,$4,$2,$5) ON CONFLICT DO NOTHING`,
    [s.equipe ?? '', s.nom, `${action}:${s.nom}:${Date.now()}`, action, texte.slice(0, 500)]).catch((e) => console.error('[staff] journal rotation :', e.message));
}

/** Notification déjà émise pendant la période de budget en cours (une remise à zéro réarme les alertes). */
export async function dejaNotifie(id: number, type: string): Promise<boolean> {
  return (await sqlRaw(`SELECT 1 FROM staff_notifications n JOIN staff_sessions s ON s.id = n.session_id
    WHERE n.session_id = $1 AND n.type = $2 AND n.cree_le >= s.periode_debut LIMIT 1`, [id, type])).rowCount! > 0;
}

/**
 * Remise à zéro du compteur de budget (nouvelle période) : tokens_eq repart de 0, periode_debut = maintenant.
 * L'historique (staff_usage) est conservé. Une session arrêtée pour budget redevient « en pause » (réveillable).
 */
export async function razBudget(ids: number[]): Promise<number> {
  if (!ids.length) return 0;
  const r = await sqlRaw(`UPDATE staff_sessions SET tokens_eq = 0, periode_debut = now(), etat = CASE WHEN etat = 'budget' THEN 'pause' ELSE etat END, maj_le = now()
    WHERE id = ANY($1::int[]) RETURNING id`, [ids]);
  for (const x of r.rows) {
    await journaliser(x.id, 'systeme', { texte: 'compteur de budget remis à zéro (nouvelle période ; historique conservé)' });
    diffuser('session', await vueSession(x.id));
  }
  return r.rowCount ?? 0;
}
