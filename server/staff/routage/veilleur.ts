/*
 * @id     staff.routes.veilleur
 * @do     servir_api_veilleur
 * @role   controleur
 * @layer  api
 * @human  Staff, routes : veilleur — permissions en attente, réévaluation, règles, interdits, quota.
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

import { ui, id, asyncH } from './commun';
import { VeilleEquipeSchema, RenouvSchema } from './interface';
import { ecritureSeuleDe, NouvelleTache } from './agents';

// ───────────── Veilleur ─────────────
/** Réglages d'équipe : superviseur (chef qui reçoit les digests) et veille. */
ui.get('/equipes/:nom/veille', asyncH(async (req, res) => { res.json(await configEquipe(String(req.params.nom))); }));
ui.put('/equipes/:nom/veille', asyncH(async (req, res) => {
  const b = z.object({ superviseur: z.string().max(31).nullable().optional(), veille: VeilleEquipeSchema.nullable().optional() }).strict().parse(req.body ?? {});
  res.json(await definirEquipe(String(req.params.nom).slice(0, 60), b));
}));
/**
 * Renouvellement automatique de l'équipe : { auto_renouvellement: { actif, max_par_jour, plafond_tokens_equipe, attente_min, delai_min, objectifs } | null }.
 * Les objectifs se cochent un par un : POST /equipes/:nom/objectifs/:oid { fait }.
 */
ui.get('/equipes/:nom/renouvellement', asyncH(async (req, res) => { res.json(await configEquipe(String(req.params.nom))); }));
ui.put('/equipes/:nom/renouvellement', asyncH(async (req, res) => {
  const b = z.object({ auto_renouvellement: RenouvSchema.nullable() }).strict().parse(req.body ?? {});
  res.json(await definirRenouvellementEquipe(String(req.params.nom).slice(0, 60), b.auto_renouvellement));
}));
ui.post('/equipes/:nom/objectifs/:oid', asyncH(async (req, res) => {
  const b = z.object({ fait: z.boolean() }).strict().parse(req.body ?? {});
  res.json(await cocherObjectif(String(req.params.nom).slice(0, 60), String(req.params.oid).slice(0, 40), b.fait));
}));
/** Coche (ou décoche) un objectif propre à une session (politique `auto_renouvellement` de la session). */
ui.post('/sessions/:id/objectifs/:oid', asyncH(async (req, res) => {
  const b = z.object({ fait: z.boolean() }).strict().parse(req.body ?? {});
  const s0 = await getSession(id(req));
  if (!s0) throw new Error('session inconnue');
  const p = normaliserRenouvellement(s0.auto_renouvellement ?? null);
  const oid = String(req.params.oid).slice(0, 40);
  if (!p?.objectifs?.some((o) => o.id === oid)) throw new Error(`objectif « ${oid} » inconnu pour ${s0.nom}`);
  await majSession(s0.id, { auto_renouvellement: { ...p, objectifs: p.objectifs.map((o) => (o.id === oid ? { ...o, fait: b.fait } : o)) } } as any);
  const v = await vueSession(s0.id);
  diffuser('session', v);
  res.json(v);
}));
/** Journal du veilleur : ?equipe=…&depuis=ISO (compte rendu de répétition). */
ui.get('/veille', asyncH(async (req, res) => {
  const q = z.object({ equipe: z.string().max(60).optional(), depuis: z.string().datetime({ offset: true }).optional() }).parse(req.query);
  res.json(await journalVeille(q.equipe, q.depuis));
}));
/** Passage immédiat (exploitation, essais) ; { simulation: true, equipe } = à blanc, rien n'est envoyé. */
ui.post('/veille/passage', asyncH(async (req, res) => {
  const b = z.object({ simulation: z.boolean().default(false), equipe: z.string().max(60).optional() }).parse(req.body ?? {});
  res.json(await passageVeille(Date.now(), b));
}));

ui.post('/pause-generale', asyncH(async (req, res) => {
  const { equipe } = z.object({ equipe: z.string().max(60).optional() }).parse(req.body ?? {});
  res.json({ en_pause: await pauseGenerale(equipe) });
}));
ui.post('/sessions/:id/budget/raz', asyncH(async (req, res) => { res.json({ remises_a_zero: await razBudget([id(req)]) }); }));
ui.post('/equipes/:nom/budget/raz', asyncH(async (req, res) => {
  const nom = String(req.params.nom);
  const ids = (await listeSessions()).filter((s) => s.equipe === nom || s.projet === nom).map((s) => s.id);
  res.json({ equipe: nom, remises_a_zero: await razBudget(ids) });
}));
/** Consommation par session : période en cours (depuis la remise à zéro) et total sur toute la vie de la session. */
ui.get('/usage/resume', asyncH(async (_req, res) => {
  res.json((await sqlRaw(`SELECT s.nom, s.equipe, s.periode_debut, s.tokens_eq AS tokens_periode, s.budget_tokens,
    coalesce((SELECT sum(u.tokens_eq) FROM staff_usage u WHERE u.session_id = s.id), 0)::bigint AS tokens_total,
    coalesce((SELECT sum(u.cout_usd) FROM staff_usage u WHERE u.session_id = s.id AND u.ts >= s.periode_debut), 0) AS cout_periode
    FROM staff_sessions s WHERE NOT s.archivee ORDER BY s.equipe NULLS LAST, s.id`)).rows);
}));
ui.post('/sessions/:id/demarrer', asyncH(async (req, res) => { const s0 = await getSession(id(req)); await demarrer(id(req), { reprise: !!s0?.cli_session_id, origine: estOpsLocal(req) ? 'auto' : 'humain' }); res.json(await vueSession(id(req))); }));
ui.post('/sessions/:id/pause', asyncH(async (req, res) => { await arreter(id(req), 'pause', 'humain'); res.json(await vueSession(id(req))); }));
ui.post('/sessions/:id/arreter', asyncH(async (req, res) => { await arreter(id(req), 'arretee', 'humain'); res.json(await vueSession(id(req))); }));
ui.post('/sessions/:id/interrompre', asyncH(async (req, res) => { await interrompre(id(req)); res.json({ ok: true }); }));
ui.post('/sessions/:id/archiver', asyncH(async (req, res) => {
  if (estVivante(id(req))) await arreter(id(req), 'arretee', 'humain');
  await majSession(id(req), { archivee: true, sel: nouveauSel() }); // révoque le jeton d'agent
  await traiterNotifications(id(req)); // les notifications d'une session archivée passent à « traitées »
  diffuser('sessions', await vueSessions());
  res.json({ ok: true });
}));
ui.delete('/sessions/:id', asyncH(async (req, res) => {
  if (estVivante(id(req))) throw new Error('arrête la session avant de la supprimer');
  await sqlRaw('DELETE FROM staff_sessions WHERE id = $1', [id(req)]);
  await sqlRaw('UPDATE staff_notifications SET lue = true WHERE session_id = $1 AND NOT lue', [id(req)]); // session supprimée : traitées
  diffuser('sessions', await vueSessions());
  res.json({ ok: true });
}));

ui.post('/sessions/:id/parler', asyncH(async (req, res) => {
  const { texte, images } = z.object({ texte: z.string().max(50_000).default(''), images: z.array(z.string().max(120)).max(10).default([]) })
    .refine((b) => b.texte.trim() || b.images.length, { message: 'écris un message ou joins une image', path: ['texte'] }).parse(req.body);
  const s = await getSession(id(req));
  if (s && estOpsLocal(req) && estManuel(s.cli)) throw new Error(`mode manuel (quota ${s.cli}) : seul l’opérateur, depuis l’interface, peut parler aux sessions`);
  res.json(await parlerHumain(id(req), texte, images));
}));

/**
 * Image envoyée à une session (📎, coller, glisser) : corps brut, nom dans l'en-tête X-Nom (encodé). Rangée dans
 * <dossier>/recus/ après relecture de la signature (png, jpg, webp, gif ; heic converti), 20 Mo au plus.
 */
export const corpsBrut = express.raw({ type: () => true, limit: TAILLE_MAX_IMAGE + 1024 });
ui.post('/sessions/:id/recus', (req, res, next) => corpsBrut(req, res, (e?: any) => (e ? res.status(e.status === 413 ? 413 : 400).json({ error: e.status === 413 ? 'image trop lourde : 20 Mo au plus' : 'envoi illisible' }) : next())), asyncH(async (req, res) => {
  const s = await getSession(id(req));
  if (!s || s.archivee) throw new Error('session introuvable');
  let nom = 'image';
  try { nom = decodeURIComponent(String(req.headers['x-nom'] || 'image')); } catch { /* nom par défaut */ }
  const r = await enregistrerRecu(s.dossier, nom, Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0));
  res.status(201).json({ nom: r.nom, apercu: r.apercu, taille: r.taille });
}));
/** Vignette d'une image reçue (même origine que l'interface : le lien d'aperçu Tailscale est en http). */
ui.get('/sessions/:id/recus/:nom', asyncH(async (req, res) => {
  const s = await getSession(id(req));
  if (!s) throw new Error('session introuvable');
  const { chemin, format } = cheminRecu(s.dossier, String(req.params.nom));
  res.setHeader('Content-Type', mimeDe(format));
  res.setHeader('Cache-Control', 'private, max-age=86400');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  fs.createReadStream(chemin).pipe(res);
}));

ui.post('/sessions/:id/systeme', asyncH(async (req, res) => {
  const { texte } = z.object({ texte: z.string().min(1).max(5000) }).parse(req.body);
  res.json(await parlerSysteme(id(req), texte, !estOpsLocal(req)));
}));

ui.get('/sessions/:id/evenements', asyncH(async (req, res) => {
  const avant = Number(req.query.avant) || Number.MAX_SAFE_INTEGER;
  const limite = Math.min(Number(req.query.limite) || 200, 1000);
  const r = await sqlRaw('SELECT id, ts, type, donnees FROM staff_evenements WHERE session_id = $1 AND id < $2 ORDER BY id DESC LIMIT $3', [id(req), avant, limite]);
  res.json(r.rows.reverse());
}));

export const attentes = new Map<number, Array<(d: { etat: string; raison: string | null }) => void>>();
export async function deciderHumain(pid: number, etat: 'allow' | 'deny', raison: string | null) {
  const r = await sqlRaw(`UPDATE staff_permissions SET etat = $2, raison = $3, decide_le = now() WHERE id = $1 AND etat = 'attente' RETURNING session_id`, [pid, etat, raison]);
  const row = r.rows[0];
  for (const f of attentes.get(pid) ?? []) f({ etat, raison });
  attentes.delete(pid);
  if (row) {
    const reste = await sqlRaw(`SELECT 1 FROM staff_permissions WHERE session_id = $1 AND etat = 'attente' LIMIT 1`, [row.session_id]);
    const s = await getSession(row.session_id);
    if (s && s.etat === 'permission' && !reste.rowCount) await majSession(s.id, { etat: 'au_travail' });
    if (!reste.rowCount) await traiterNotifications(row.session_id, ['permission']);
    diffuser('permission', { id: pid, etat });
    diffuser('session', await vueSession(row.session_id));
  }
}

/** Politique « full auto » : chaque demande en attente est décidée selon les interdits (plus de carte pour le reste). */
export async function reevaluerAttentes(): Promise<{ autorisees: number; refusees: number }> {
  let autorisees = 0, refusees = 0;
  for (const p of (await sqlRaw(`SELECT * FROM staff_permissions WHERE etat = 'attente' ORDER BY id`)).rows) {
    const s = await getSession(p.session_id);
    if (!s) continue;
    const d0 = deciderPermission(p.outil, p.entree, { dossier: s.dossier, interdits: await interditsPour(s), ecritureSeule: ecritureSeuleDe(s) });
    const d = estManuel(s.cli) ? enManuel(d0, p.outil, p.entree) : d0;
    if (d.decision === 'humain') continue;
    await journaliser(s.id, d.decision === 'deny' ? 'refus' : 'autorise', { texte: `${resumeDemande(p.outil, p.entree)}${d.decision === 'deny' ? ' — ' + d.raison : ' (demande en attente, validée par la nouvelle politique)'}` });
    await deciderHumain(p.id, d.decision, d.decision === 'deny' ? d.raison : 'autorisé d’office (politique full auto)');
    if (d.decision === 'deny') refusees++; else autorisees++;
  }
  return { autorisees, refusees };
}
setTimeout(() => { reevaluerAttentes().then((r) => { if (r.autorisees + r.refusees) console.log('[staff] demandes en attente réévaluées :', r); }).catch((e) => console.error('[staff] réévaluation :', e.message)); }, 8000).unref();

ui.post('/permissions/:id', asyncH(async (req, res) => {
  const b = z.object({ decision: z.enum(['allow', 'deny']), raison: z.string().max(500).optional(), toujours: z.string().max(200).optional() }).parse(req.body);
  const p = (await sqlRaw('SELECT * FROM staff_permissions WHERE id = $1', [id(req)])).rows[0];
  if (!p) throw new Error('demande introuvable');
  if (b.toujours && b.decision === 'allow') {
    const s = await getSession(p.session_id);
    if (s && !s.regles_auto.includes(b.toujours)) await majSession(s.id, { regles_auto: [...s.regles_auto, b.toujours] });
  }
  await deciderHumain(id(req), b.decision, b.raison ?? (b.decision === 'allow' ? 'autorisé par l’opérateur' : 'refusé par l’opérateur'));
  res.json({ ok: true });
}));

ui.get('/quota', (_req, res) => { res.json(etatQuota()); });
/**
 * Retour en full auto après un passage en mode manuel (quota ≥ 90 %) : décision de l’opérateur SEULEMENT, depuis l'interface
 * (connexion + TOTP) ; refusé au jeton d'exploitation locale (scripts, agents). La confirmation porte le pourcentage vu.
 */
ui.post('/quota/:fournisseur/full-auto', asyncH(async (req, res) => {
  if (estOpsLocal(req)) { res.status(403).json({ error: 'réservé à l’opérateur, depuis l’interface' }); return; }
  const f = String(req.params.fournisseur);
  if (f !== 'claude' && f !== 'codex') throw new Error('fournisseur inconnu');
  const b = z.object({ confirme: z.literal(true), pourcent_vu: z.number().min(0).max(100) }).parse(req.body);
  if (!estManuel(f)) throw new Error('pas en mode manuel');
  // Si le quota a encore monté depuis l'affichage de la confirmation, on redemande.
  if (pourcentMax(f as Fournisseur) > b.pourcent_vu + 1) throw new Error(`le quota est passé à ${pourcentMax(f as Fournisseur)} % : confirme de nouveau`);
  res.json({ ...(await revenirFullAuto(f as Fournisseur)), seuil: SEUIL_MANUEL });
}));

ui.post('/etat-fichiers', asyncH(async (_req, res) => { res.json({ fichiers: await ecrireEtats() }); }));

ui.get('/interdits', asyncH(async (_req, res) => {
  const roles = (await sqlRaw(`SELECT id, donnees->'nom' AS nom, donnees->'outils'->'interdits' AS interdits FROM staff_profils WHERE NOT archive ORDER BY id`).catch(() => ({ rows: [] }))).rows;
  res.json({
    socle: ['Lecture ou affichage des secrets : .secrets, .env*, *.env, *.token / *.pem / *.key / *.p12, id_*, ~/.ssh, ~/.codex/auth.json, ~/.claude/.credentials*, ~/.config, /etc/cloudflared, /proc/*/environ, jetons des relais Staff',
      'Lecture de l’environnement : env, printenv, set, export -p, declare -x, echo/cat de variables *TOKEN / *SECRET / *PASSWORD / *API_KEY',
      'Codex : tout patch qui touche un fichier hors du dossier de la session'],
    interdits: await listeInterdits(),
    roles,
  });
}));
export const NouvelInterdit = z.object({ portee: z.string().regex(/^[\w-]{1,60}$/).default('global'), outil: z.string().regex(/^(\*|ecriture|\w{1,40})$/),
  type: z.enum(['regex', 'glob']), motif: z.string().min(1).max(500), description: z.string().max(200).default('') });
ui.post('/interdits', asyncH(async (req, res) => {
  const b = NouvelInterdit.parse(req.body);
  const err = validerInterdit(b); if (err) throw new Error(err);
  const r = await sqlRaw('INSERT INTO staff_interdits (portee, outil, type, motif, description) VALUES ($1,$2,$3,$4,$5) RETURNING *', [b.portee, b.outil, b.type, b.motif, b.description || b.motif]);
  invaliderInterdits(); res.status(201).json(r.rows[0]);
}));
ui.patch('/interdits/:id', asyncH(async (req, res) => {
  const b = NouvelInterdit.partial().extend({ actif: z.boolean().optional() }).parse(req.body);
  const cur = (await sqlRaw('SELECT * FROM staff_interdits WHERE id = $1', [id(req)])).rows[0];
  if (!cur) throw new Error('interdit introuvable');
  const n = { ...cur, ...b };
  const err = validerInterdit(n); if (err) throw new Error(err);
  await sqlRaw('UPDATE staff_interdits SET portee=$2, outil=$3, type=$4, motif=$5, description=$6, actif=$7 WHERE id=$1', [id(req), n.portee, n.outil, n.type, n.motif, n.description, n.actif]);
  invaliderInterdits(); res.json(n);
}));
ui.delete('/interdits/:id', asyncH(async (req, res) => {
  await sqlRaw('DELETE FROM staff_interdits WHERE id = $1', [id(req)]); invaliderInterdits(); res.json({ ok: true });
}));
/** Essai d'une demande contre la politique (page Interdits : « tester une commande »). */
ui.post('/interdits/essai', asyncH(async (req, res) => {
  const b = z.object({ outil: z.string().max(40).default('Bash'), commande: z.string().max(4000), profil_id: z.string().max(60).optional() }).parse(req.body);
  const entree = b.outil === 'Bash' ? { command: b.commande } : { file_path: b.commande };
  const prof = b.profil_id ? (await sqlRaw('SELECT donnees FROM staff_profils WHERE id = $1', [b.profil_id]).catch(() => ({ rows: [] }))).rows[0]?.donnees : {};
  res.json(deciderPermission(b.outil, entree, { dossier: '/tmp', interdits: await interditsPour({ profil_id: b.profil_id ?? null, profil_json: prof ?? {} }) }));
}));

ui.get('/connexions', asyncH(async (_req, res) => {
  res.json((await sqlRaw(`SELECT ts, compte, ip, left(ua, 120) AS ua, etape, resultat FROM staff_connexions ORDER BY id DESC LIMIT 200`)).rows);
}));
ui.get('/push/cle', (_req, res) => { res.json({ cle: clePublique() }); });
ui.post('/push/abonner', asyncH(async (req, res) => {
  const b = z.object({ endpoint: z.string().url().max(1000), keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(100) }) }).parse(req.body?.abonnement);
  await abonner(b, String(req.headers['user-agent'] || ''));
  res.json({ ok: true });
}));
ui.post('/push/test', asyncH(async (_req, res) => {
  res.json({ envoyes: await pousser({ type: 'test', titre: 'Staff : notification de test', corps: 'Les notifications arrivent sur cet appareil.' }) });
}));

ui.post('/notifications/lues', asyncH(async (_req, res) => { await sqlRaw('UPDATE staff_notifications SET lue = true WHERE NOT lue'); diffuser('notifications_maj', {}); res.json({ ok: true }); }));
ui.post('/notifications/:id/traitee', asyncH(async (req, res) => {
  await sqlRaw('UPDATE staff_notifications SET lue = true WHERE id = $1', [id(req)]); diffuser('notifications_maj', {}); res.json({ ok: true });
}));
ui.post('/sessions/:id/notifications/traitees', asyncH(async (req, res) => { res.json({ traitees: await traiterNotifications(id(req)) }); }));
/** Réapplique la politique aux demandes encore en attente (ex. après un changement d'interdits). */
ui.post('/permissions/reevaluer', asyncH(async (_req, res) => { res.json(await reevaluerAttentes()); }));

ui.get('/messages', asyncH(async (req, res) => {
  const limite = Math.min(Number(req.query.limite) || 100, 500);
  const r = await sqlRaw(`SELECT m.*, coalesce(json_agg(json_build_object('a', d.session_nom, 'etat', d.etat)) FILTER (WHERE d.session_nom IS NOT NULL), '[]') AS accuses
    FROM staff_messages m LEFT JOIN staff_destinataires d ON d.message_id = m.id GROUP BY m.id ORDER BY m.id DESC LIMIT $1`, [limite]);
  res.json(r.rows);
}));

ui.post('/messages', asyncH(async (req, res) => {
  const b = z.object({ a: z.string().min(1), corps: z.string().min(1).max(50_000), prio: z.enum(PRIOS as [string, ...string[]]).optional() }).parse(req.body);
  res.json({ id: await emettre('humain', { a: b.a, corps: b.corps, prio: b.prio as any }) });
}));

ui.get('/taches', asyncH(async (_req, res) => {
  res.json((await sqlRaw(`SELECT * FROM staff_taches ORDER BY CASE etat WHEN 'bloquee' THEN 0 WHEN 'en_cours' THEN 1 WHEN 'a_faire' THEN 2 ELSE 3 END, id DESC LIMIT 300`)).rows);
}));
ui.post('/taches', asyncH(async (req, res) => {
  const b = NouvelleTache.parse(req.body);
  res.json({ id: await creerTache('humain', b.assigne, b.titre, b.budget ?? 0, b.attend ?? null) });
}));
ui.post('/taches/:id', asyncH(async (req, res) => {
  const b = z.object({ etat: z.enum(['fait', 'bloque', 'note', 'en_cours']), texte: z.string().max(20_000).default('') }).parse(req.body);
  await majTache('humain', id(req), b.etat, b.texte);
  res.json({ ok: true });
}));

ui.get('/usage', asyncH(async (_req, res) => {
  // Jour calendaire de Paris, renvoyé en TEXTE (un type date serait converti en minuit local puis en UTC : veille).
  const r = await sqlRaw(`SELECT s.nom, to_char(u.ts AT TIME ZONE 'Europe/Paris', 'YYYY-MM-DD') AS jour, sum(u.tokens_eq)::bigint AS tokens_eq,
    sum(u.input_tokens)::bigint AS entree, sum(u.output_tokens)::bigint AS sortie, sum(u.cache_creation)::bigint AS cache_ecrit, sum(u.cache_read)::bigint AS cache_lu, sum(u.cout_usd) AS cout_usd
    FROM staff_usage u JOIN staff_sessions s ON s.id = u.session_id GROUP BY s.nom, jour ORDER BY jour DESC, s.nom`);
  res.json(r.rows);
}));
