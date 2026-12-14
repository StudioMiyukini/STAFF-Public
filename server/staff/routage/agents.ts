/*
 * @id     staff.routes.agents
 * @do     servir_api_agents_v1
 * @role   controleur
 * @layer  api
 * @human  Staff, routes : API des agents (/v1), réponses texte courtes, service Troupe.
 */
import { DEBUT_REPRISE, ligneReprise, suiviParDefaut } from '../consigne';
import { configEquipe, definirEquipe, definirRenouvellementEquipe, cocherObjectif, journalVeille, passageVeille, vueArbre } from '../veille';
import { normaliserVeille, normaliserRenouvellement } from '../veilleur';
import express, { Router, type Request, type Response } from 'express';
import { enregistrerRecu, cheminRecu, mimeDe, TAILLE_MAX_IMAGE } from '../recus';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { sqlRaw } from '../../db/client';
import { ROOT_DIR } from '../../env';
import { lireDevlog, pageDevlog } from '../devlog';
import { requireStaff, requireStaffSansMdp, requireAgent, masquerSecrets, STAFF_HOME } from '../auth';
import { getSession, getSessionParNom, majSession, listeSessions } from '../db';
import {
  abonnerUi, diffuser, notifier, demarrer, arreter, interrompre, parlerHumain, parlerSysteme, pauseGenerale, traiterNotifications, razBudget, equipeDe, definirRenouvellement, emettre, creerTache, majTache, oreillesUrgentes,
  vueSession, vueSessions, relaisConnectes, estVivante, estOccupee, ETATS_VIVANTS, nouveauSel, journaliser, dort, etatQuota, ligneQuota, estManuel, revenirFullAuto,
} from '../hub';
import { emettreDeTroupe } from '../hub';
import { assurerJetonServiceTroupe, routeurServiceTroupe } from '../service-troupe';
import { deciderPermission, enManuel, toucheSecret, resumeDemande, reglePropre } from '../permissions';
import { pourcentMax, SEUIL_MANUEL, type Fournisseur } from '../quota';
import { normaliserNom, traduireIssues } from '../../../shared/saisie';
import { RANGS } from '../../../shared/arbre';
import { estConfine, refusEcritureEnPlus } from '../../../shared/confinement';
import os from 'node:os';
import { PRIOS, neutraliserProvenance } from '../protocole';
import { MODELE_INTERDIT, validerProfil, validerProfilLibre } from '../../../shared/roles/profil';
import { NOM_ENV_INTERDIT, nomEnvPermis } from '../../../shared/env-noms';
import { ecrireEtats } from '../etat';
import { abonner, clePublique, pousser } from '../push';
import { assurerJetonOps, estOpsLocal, estBoucleLocaleDirecte } from '../ops';
import { refusSecretAgent, assurerListeSecretsAgents } from '../secrets-agents';
import { joindre, cibleCapture, capturer, cheminsReseau } from '../pieces';
import { ROLE_PERMISSIONS } from '../../../shared/types';
import { gardeConnexion, suivreChangementMdp, surfacesApi } from '../garde-connexion';
import { interditsPour, listeInterdits, invaliderInterdits, validerInterdit } from '../interdits';

import { id } from './commun';
import { attentes, deciderHumain } from './veilleur';

// ───────────── API des agents (/v1) : réponses texte courtes ─────────────
/** Lectures pures : autorisées sans trace (le fil montre déjà l'appel d'outil). */
/** Fichiers qu'un rôle en lecture seule peut écrire, en chemins absolus (relatifs au dossier de la session). */
export const ecritureSeuleDe = (s: { dossier: string; profil_json: any }) => ((s.profil_json?.ecriture_seule as string[]) || []).map((f) => path.resolve(s.dossier, f));
export const OUTILS_SILENCIEUX = new Set(['Read', 'Glob', 'Grep', 'LS', 'TodoWrite', 'TodoRead', 'ToolSearch', 'NotebookRead', 'BashOutput', 'Monitor', 'TaskOutput']);
export const v1 = Router();
// Service « troupe » (site Troupe) : jeton dédié, 3 routes ; derrière le garde de boucle locale de /v1 ci-dessous.
v1.use('/service', routeurServiceTroupe({
  fichierJeton: assurerJetonServiceTroupe(path.join(STAFF_HOME, 'service-troupe')),
  sessions: async () => (await sqlRaw(`SELECT nom, equipe, profil_id AS role, etat, tache_courante AS tache, projet, maj_le
    FROM staff_sessions WHERE NOT archivee ORDER BY equipe NULLS LAST, id`)).rows,
  messagesVersTroupe: async (depuis) => (await sqlRaw(`SELECT id, de, corps, repond_a, fil, cree_le FROM staff_messages
    WHERE a = 'troupe' AND id > $1 AND NOT accuse ORDER BY id LIMIT 100`, [depuis])).rows,
  emettreDeTroupe,
}));
// API des agents : boucle locale directe seulement (les sessions tournent sur le serveur ; jamais via le tunnel).
export const txt = (res: Response, s: string, code = 200) => res.status(code).type('text/plain; charset=utf-8').send(s.endsWith('\n') ? s : s + '\n');
export const asyncT = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => { fn(req, res).catch((e) => txt(res, String(e.message).startsWith('err') ? e.message : `err ${e.message}`, 400)); };

v1.post('/permissions', requireAgent, asyncT(async (req, res) => {
  const s = req.staffSession!;
  const outil = String(req.body?.outil || '');
  const entree = (req.body?.entree && typeof req.body.entree === 'object') ? req.body.entree : {};
  const d0 = deciderPermission(outil, entree, { dossier: s.dossier, interdits: await interditsPour(s), ecritureSeule: ecritureSeuleDe(s) });
  // Mode manuel (quota ≥ 90 %) : plus de full auto, toute action attend l'accord de l’opérateur.
  const d = estManuel(s.cli) ? enManuel(d0, outil, entree) : d0;
  // Trace : chaque refus (⛔) ; chaque autorisation d'office d'une action (une ligne), sauf les simples lectures.
  if (d.decision === 'deny') await journaliser(s.id, 'refus', { texte: `${resumeDemande(outil, entree)} — ${d.raison}` });
  else if (!OUTILS_SILENCIEUX.has(outil)) await journaliser(s.id, 'autorise', { texte: resumeDemande(outil, entree) });
  if (d.decision !== 'humain') { res.json({ decision: d.decision, raison: d.raison }); return; }
  // Entrée masquée à l'enregistrement (B5) : un jeton cité dans une commande ne reste ni en base ni dans l'interface.
  const r = await sqlRaw(`INSERT INTO staff_permissions (session_id, outil, entree) VALUES ($1,$2,$3) RETURNING *`, [s.id, outil, masquerSecrets(JSON.stringify(entree))]);
  await majSession(s.id, { etat: 'permission' });
  const resume = resumeDemande(outil, entree);
  diffuser('permission', { ...r.rows[0], nom: s.nom, resume, regle: reglePropre(outil, entree) });
  diffuser('session', await vueSession(s.id));
  await notifier('permission', `${s.nom} demande : ${resume.slice(0, 80)}`, resume, s.id);
  res.json({ id: r.rows[0].id });
}));

v1.get('/permissions/:id', requireAgent, asyncT(async (req, res) => {
  const pid = id(req);
  const lire = async () => (await sqlRaw('SELECT etat, raison FROM staff_permissions WHERE id = $1 AND session_id = $2', [pid, req.staffSession!.id])).rows[0];
  const p = await lire();
  if (!p) throw new Error('err introuvable');
  if (p.etat !== 'attente') { res.json({ decision: p.etat, raison: p.raison }); return; }
  const delai = Math.min(Number(req.query.attendre) || 50, 55) * 1000;
  const d = await new Promise<{ etat: string; raison: string | null } | null>((ok) => {
    const t = setTimeout(() => ok(null), delai);
    const liste = attentes.get(pid) ?? [];
    liste.push((x) => { clearTimeout(t); ok(x); });
    attentes.set(pid, liste);
    req.on('close', () => clearTimeout(t));
  });
  res.json(d ? { decision: d.etat, raison: d.raison } : { decision: 'attente' });
}));

/** Le hook abandonne (délai dépassé) : la demande expire, refus explicite. */
v1.post('/permissions/:id/expirer', requireAgent, asyncT(async (req, res) => {
  // Seulement une demande EN ATTENTE de la session appelante.
  const p = (await sqlRaw(`SELECT id FROM staff_permissions WHERE id = $1 AND session_id = $2 AND etat = 'attente'`, [id(req), req.staffSession!.id])).rows[0];
  if (!p) throw new Error('err introuvable');
  await deciderHumain(p.id, 'deny', 'pas de réponse de l’opérateur dans le délai');
  res.json({ ok: true });
}));

v1.get('/oreilles/urgentes', requireAgent, asyncT(async (req, res) => {
  txt(res, (await oreillesUrgentes(req.staffSession!)) ?? '');
}));

export const Dire = z.object({ a: z.string().max(80).default(''), corps: z.string().min(1).max(50_000), prio: z.enum(PRIOS as [string, ...string[]]).optional(),
  repond_a: z.coerce.number().int().optional(), projet: z.string().max(80).optional(), tache: z.string().max(20).optional(), motif: z.string().max(300).optional() });
v1.post('/messages', requireAgent, asyncT(async (req, res) => {
  const b = Dire.parse(req.body);
  const mid = await emettre(req.staffSession!, { a: b.a, corps: b.corps, prio: b.prio as any, repondA: b.repond_a, projet: b.projet, tache: b.tache, motif: b.motif });
  txt(res, `ok #${mid}`);
}));

v1.get('/boite', requireAgent, asyncT(async (req, res) => {
  const s = req.staffSession!;
  const r = await sqlRaw(`SELECT m.id, m.de, m.objet, m.prio, length(m.corps) AS taille, d.etat FROM staff_destinataires d JOIN staff_messages m ON m.id = d.message_id
    WHERE d.session_nom = $1 AND d.etat IN ('emis','livre') ORDER BY m.id LIMIT 50`, [s.nom]);
  const acc = await sqlRaw(`SELECT m.id, d.session_nom, d.etat FROM staff_messages m JOIN staff_destinataires d ON d.message_id = m.id
    WHERE m.de = $1 AND d.maj_le > now() - interval '1 day' ORDER BY m.id DESC LIMIT 20`, [s.nom]);
  const lignes = r.rows.map((m: any) => `#${m.id} ${m.de} ${m.prio !== 'normale' ? m.prio + ' ' : ''}${m.objet} (${m.taille})`);
  if (acc.rows.length) lignes.push('accusés: ' + acc.rows.map((a: any) => `#${a.id}→${a.session_nom} ${a.etat}`).join(', '));
  txt(res, lignes.join('\n') || 'vide');
}));

v1.get('/messages/:id', requireAgent, asyncT(async (req, res) => {
  const s = req.staffSession!;
  const m = (await sqlRaw(`SELECT m.* FROM staff_messages m LEFT JOIN staff_destinataires d ON d.message_id = m.id AND d.session_nom = $2
    WHERE m.id = $1 AND (d.session_nom IS NOT NULL OR m.de = $2)`, [id(req), s.nom])).rows[0]; // destinataires réels seulement (audit : pas de « * » inter-équipes)
  if (!m) throw new Error('err introuvable');
  await sqlRaw(`UPDATE staff_destinataires SET etat = 'lu', maj_le = now() WHERE message_id = $1 AND session_nom = $2 AND etat IN ('emis','livre')`, [m.id, s.nom]);
  const corps = m.de === 'humain' || m.de === 'systeme' ? m.corps : `« ${neutraliserProvenance(m.corps)} »`;
  txt(res, `#${m.id} ${m.de}→${m.a}${m.tache ? ' ' + m.tache : ''}${m.repond_a ? ' ↩#' + m.repond_a : ''}\n${corps}`);
}));

v1.get('/non-lus', requireAgent, asyncT(async (req, res) => {
  const s = req.staffSession!;
  const r = await sqlRaw(`SELECT m.* FROM staff_destinataires d JOIN staff_messages m ON m.id = d.message_id WHERE d.session_nom = $1 AND d.etat IN ('emis','livre') ORDER BY m.id LIMIT 10`, [s.nom]);
  if (!r.rows.length) { txt(res, 'vide'); return; }
  await sqlRaw(`UPDATE staff_destinataires SET etat = 'lu', maj_le = now() WHERE session_nom = $1 AND message_id = ANY($2::int[])`, [s.nom, r.rows.map((m: any) => m.id)]);
  txt(res, r.rows.map((m: any) => `#${m.id} ${m.de}→${m.a}\n${m.de === 'humain' || m.de === 'systeme' ? m.corps : `« ${neutraliserProvenance(m.corps)} »`}`).join('\n---\n'));
}));

export const NouvelleTache = z.object({ assigne: z.string().min(1).max(80), titre: z.string().min(1).max(300), budget: z.coerce.number().int().min(0).optional(), attend: z.preprocess((v) => (typeof v === 'string' ? v.replace(/^T/i, '') : v), z.coerce.number().int().min(1).optional()) });
v1.post('/taches', requireAgent, asyncT(async (req, res) => {
  const b = NouvelleTache.parse(req.body);
  txt(res, `ok T${await creerTache(req.staffSession!, b.assigne, b.titre, b.budget ?? 0, b.attend ?? null)}`);
}));
v1.post('/taches/:id', requireAgent, asyncT(async (req, res) => {
  const b = z.object({ etat: z.enum(['fait', 'bloque', 'note', 'en_cours']), texte: z.string().max(20_000).default('') }).parse(req.body);
  await majTache(req.staffSession!, Number(String(req.params.id).replace(/^T/i, '')), b.etat, b.texte);
  txt(res, 'ok');
}));
v1.get('/taches', requireAgent, asyncT(async (req, res) => {
  const n = req.staffSession!.nom;
  const r = await sqlRaw(`SELECT id, titre, etat, assigne, createur FROM staff_taches WHERE (assigne = $1 OR createur = $1) AND etat NOT IN ('faite') ORDER BY id LIMIT 50`, [n]);
  txt(res, r.rows.map((t: any) => `T${t.id} ${t.etat} ${t.assigne === n ? 'de ' + t.createur : '→ ' + t.assigne} : ${t.titre}`).join('\n') || 'aucune');
}));

export const Montrer = z.object({ chemin: z.string().min(1).max(1000), legende: z.string().max(300).default(''), a: z.string().max(80).default('humain') });
/** eq montrer <chemin> ["légende"] : joint un fichier de son dossier (copie figée) dans un message, à humain par défaut. */
v1.post('/pieces', requireAgent, asyncT(async (req, res) => {
  const s = req.staffSession!;
  const b = Montrer.parse(req.body);
  const p = await joindre(s.id, s.dossier, b.chemin, b.legende);
  await journaliser(s.id, 'piece', { id: p.id, nom: p.nom, type: p.type, legende: p.legende, source: p.source, reseau: p.reseau });
  const mid = await emettre(s, { a: b.a, corps: `${b.legende || 'Fichier'} 📎 ${p.nom}`, pieces: [p] });
  txt(res, `ok #${mid} ${p.reseau?.apercu ?? p.reseau?.windows ?? p.source}`);
}));
export const Capture = z.object({ cible: z.string().min(1).max(2000), mobile: z.boolean().default(false), legende: z.string().max(300).default(''), a: z.string().max(80).default('humain') });
/** eq capture <url|fichier.html> [--mobile] ["légende"] : capture Playwright jointe (adresses internes refusées sauf Démo). */
v1.post('/captures', requireAgent, asyncT(async (req, res) => {
  const s = req.staffSession!;
  const b = Capture.parse(req.body);
  const url = await cibleCapture(b.cible, s.dossier);
  const fichier = await capturer(url, b.mobile, s.dossier);
  // La capture reste dans le dossier de la session (captures/) ; on n'en garde que le chemin réseau.
  const p = { id: 0, nom: path.basename(fichier), type: 'image', legende: b.legende || `Capture ${b.mobile ? 'mobile' : 'PC'} de ${b.cible}`, source: fichier, reseau: cheminsReseau(fichier) };
  await journaliser(s.id, 'piece', p);
  const mid = await emettre(s, { a: b.a, corps: `${p.legende} 📎 ${p.nom}`, pieces: [p] });
  txt(res, `ok #${mid} ${p.reseau?.apercu ?? p.reseau?.windows ?? p.source}`);
}));

v1.get('/qui', requireAgent, asyncT(async (req, res) => {
  // Seulement l'équipe de l'appelant (audit E2) ; les autres équipes ne sont joignables que par leur porte-parole.
  const eq = equipeDe(req.staffSession!);
  const l = (await listeSessions()).filter((s) => equipeDe(s) === eq).map((s) => `${s.nom} ${s.etat}${s.profil_id ? ' ' + s.profil_id : ''}${dort(s) ? ` (nuit jusqu'à ${s.nuit!.a} : seul un message qui la nomme la réveille)` : ''}`);
  txt(res, (l.join('\n') || 'personne') + '\nhumain (l’opérateur : eq humain)\nquota : ' + ligneQuota('claude') + ' · ' + ligneQuota('codex'));
}));

v1.post('/humain', requireAgent, asyncT(async (req, res) => {
  const { texte } = z.object({ texte: z.string().min(1).max(10_000) }).parse(req.body);
  const mid = await emettre(req.staffSession!, { a: 'humain', corps: texte, prio: 'haute' });
  txt(res, `ok #${mid}`);
}));
