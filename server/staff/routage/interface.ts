/*
 * @id     staff.routes.interface
 * @do     servir_api_interface
 * @role   controleur
 * @layer  api
 * @human  Staff, routes : API de l'interface humaine — flux, présence, sessions, parole, pièces, tâches.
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

import { ui, id, asyncH, erreurChamp } from './commun';

// ───────────── Interface humaine ─────────────
ui.get('/flux', (_req, res) => abonnerUi(res));
/** Présence humaine (clic, frappe, toucher) : prolonge la connexion (voir requireStaff). */
ui.post('/presence', (_req, res) => { res.json({ ok: true }); });

ui.get('/etat', asyncH(async (_req, res) => {
  const [perms, notifs] = await Promise.all([
    sqlRaw(`SELECT p.*, s.nom FROM staff_permissions p JOIN staff_sessions s ON s.id = p.session_id WHERE p.etat = 'attente' ORDER BY p.id`),
    sqlRaw(`SELECT n.*, s.nom AS session_nom, s.equipe AS session_equipe FROM staff_notifications n LEFT JOIN staff_sessions s ON s.id = n.session_id ORDER BY n.id DESC LIMIT 100`),
  ]);
  res.json({ quota: etatQuota(), sessions: await vueSessions(), arbre: await vueArbre(), relais: relaisConnectes(), permissions: perms.rows.map((p: any) => ({ ...p, resume: resumeDemande(p.outil, p.entree), regle: reglePropre(p.outil, p.entree) })), notifications: notifs.rows });
}));

/** Variables d'environnement de session : noms sûrs seulement (pas de PATH, LD_*, NODE_*, EQ_*, CLAUDE_*…). */
export const EnvSession = z.record(z.string().regex(/^[A-Z][A-Z0-9_]{1,40}$/).refine((k) => !NOM_ENV_INTERDIT.test(k), 'variable réservée'), z.string().max(500));
export const SecretsEnv = z.record(z.string().regex(/^[A-Z][A-Z0-9_]{1,40}$/).refine((k) => !NOM_ENV_INTERDIT.test(k), 'variable réservée'), z.string().regex(/^(\/opt\/staff\/\.secrets|\/opt\/staff\/\.secrets-2)\/[\w.-]+$/, 'chemin de secret non autorisé')
  .superRefine((f, ctx) => { const r = refusSecretAgent(f); if (r) ctx.addIssue({ code: z.ZodIssueCode.custom, message: r }); }));

export const HM = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'heure HH:MM attendue');
export const NuitSchema = z.object({ de: HM, a: HM }).strict();
/** Veilleur : { actif, inactivite_min, relance_min, battement_min } ; bornes appliquées par normaliserVeille. */
export const VeilleSchema = z.object({ actif: z.boolean().optional(), inactivite_min: z.coerce.number().int().min(1).max(240).optional(), relance_min: z.coerce.number().int().min(1).max(240).optional(), battement_min: z.coerce.number().int().min(0).max(1440).optional(), fige_min: z.coerce.number().int().min(5).max(480).optional() }).strict();
/** Veille d'ÉQUIPE : en plus, guet (equipe_figee_min, alerte_fait), sitrep périodique (sitrep_min) et mode nuit (ST-4, ST-6). */
export const VeilleEquipeSchema = VeilleSchema.extend({
  equipe_figee_min: z.coerce.number().int().min(0).max(1440).optional(), alerte_fait: z.boolean().optional(),
  sitrep_min: z.coerce.number().int().min(0).max(1440).optional(),
  nuit: z.union([z.boolean(), z.object({ debut: z.string().max(5).optional(), fin: z.string().max(5).optional(), facteur: z.coerce.number().min(1).max(10).optional(), push: z.enum(['critique', 'tout', 'aucun']).optional() }).strict()]).nullable().optional(),
}).strict();
/** Renouvellement automatique : bornes et objectifs appliqués par normaliserRenouvellement (erreur lisible sinon). */
export const RenouvSchema = z.object({
  actif: z.boolean().optional(), max_par_jour: z.coerce.number().int().min(0).max(24).optional(),
  plafond_tokens_equipe: z.coerce.number().int().min(0).max(1_000_000_000).optional(),
  attente_min: z.coerce.number().int().min(1).max(720).optional(), delai_min: z.coerce.number().int().min(0).max(720).optional(),
  objectifs: z.array(z.union([z.string().max(300), z.object({ id: z.string().max(40).optional(), texte: z.string().min(1).max(300), fait: z.boolean().optional() }).strict()])).max(50).optional(),
}).strict();
/** Rotation de contexte (ST-5) : seuil (fraction de 200 k), au plus N rotations et plafond de tokens de la lignée sur 24 h. */
export const RotationSchema = z.object({
  seuil_contexte: z.coerce.number().min(0.1).max(0.95).optional(), max_par_jour: z.coerce.number().int().min(1).max(24).optional(),
  plafond_tokens_lignee: z.coerce.number().int().min(100_000).max(100_000_000).optional(),
}).strict();
export const NomSession = z.string().regex(/^[a-z][a-z0-9-]{1,30}$/, 'nom de session attendu');
export const CreerSession = z.object({
  // Normalisé (minuscules, sans accents, tirets) : « Coordinateur Équipe » → « coordinateur-equipe ».
  nom: z.preprocess((v) => normaliserNom(v), z.string().regex(/^[a-z][a-z0-9-]{1,30}$/, 'de 2 à 31 caractères : lettres, chiffres et tirets').refine((n) => !['humain', 'systeme', 'staff'].includes(n), 'nom réservé (humain, systeme, staff)')),
  /** Absent : /opt/staff/espace/<équipe ou nom>. */
  dossier: z.string().trim().optional().refine((d) => !d || path.isAbsolute(d), 'chemin absolu attendu (ex. /opt/staff/espace/mon-equipe)'),
  machine: z.string().default('srv'),
  profil_id: z.string().optional(),
  profil: z.record(z.string(), z.any()).optional(),
  mission: z.string().max(20_000).default(''),
  equipe: z.preprocess((v) => (v == null || v === '' ? undefined : normaliserNom(v, 40) || undefined), z.string().max(40).optional()),
  projet: z.string().max(80).optional(),
  /** 0 ou absent = budget par défaut du rôle (jamais 0 = illimité à la création). */
  budget_tokens: z.preprocess((v) => (v === '' || v == null ? undefined : v), z.coerce.number().int().min(0, 'nombre positif attendu').optional()),
  regles_auto: z.array(z.string().max(200)).max(100).optional(),
  demarrer: z.boolean().default(true),
  /** Fichier de passation (relatif au dossier) : rotation automatique et renouvellement. */
  suivi: z.string().max(300).optional(),
  /** Réveils système à heure fixe (HH:MM, heure de Paris). */
  reveils: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).max(48).optional(),
  /** Mode nuit (heure de Paris) : { de: "20:00", a: "07:00" } ; la nuit, seul un message adressé nommément réveille la session. */
  nuit: NuitSchema.nullable().optional(),
  /** Veilleur, réglages propres à la session : { actif, inactivite_min, relance_min } (null = ceux de l'équipe). */
  veille: VeilleSchema.nullable().optional(),
  /** Arborescence : session sous laquelle se ranger (même équipe), ou rang forcé. */
  parent: NomSession.nullable().optional(),
  rang: z.enum(RANGS).nullable().optional(),
  /** Renouvellement automatique propre à la session (null = politique de l'équipe). */
  auto_renouvellement: RenouvSchema.nullable().optional(),
  /** Rotation de contexte propre à la session (ST-5), fusionnée à celle du rôle : seuil, bornes sur 24 h de la lignée. */
  rotation: RotationSchema.optional(),
  /** Secrets de la mission, fusionnés à ceux du profil : { NOM_VAR: "/opt/staff/.secrets/fichier" } (injectés par l'environnement). */
  secrets_env: SecretsEnv.optional(),
  /** Variables non secrètes de la mission, fusionnées à profil.env. */
  env: EnvSession.optional(),
});

export async function chargerProfil(profilId: string): Promise<{ donnees: any; version: number | null } | null> {
  try {
    const r = await sqlRaw('SELECT * FROM staff_profils WHERE id = $1 AND NOT archive', [profilId]);
    const row = r.rows[0];
    if (!row) return null;
    const donnees = row.donnees ?? row.profil ?? row.contenu ?? row;
    return { donnees: typeof donnees === 'string' ? JSON.parse(donnees) : donnees, version: row.version ?? null };
  } catch { return null; }
}

/** Création d'une session (route POST /sessions et renouvellement). */
/** `humain` : création depuis l'interface ; sinon (script d'exploitation) le démarrage est refusé en mode manuel. */
/** Budget d'une session sans budget de rôle (profil libre). */
export const BUDGET_PAR_DEFAUT = 1_000_000;
export const RACINE_DOSSIERS = '/opt/staff/espace';

export async function creerSession(b: z.infer<typeof CreerSession>, humain = false) {
  if (await getSessionParNom(b.nom)) throw erreurChamp('nom', `le nom « ${b.nom} » est déjà pris`);
  // Dossier : par défaut /opt/staff/espace/<équipe ou nom> ; créé seulement sous /opt/staff/espace, ailleurs il doit exister.
  const dossier = path.resolve(b.dossier || path.join(RACINE_DOSSIERS, b.equipe || b.nom));
  // Sous /opt/staff/espace par chemins réels (un lien symbolique ne fait pas créer de dossier ailleurs).
  const sousRacine = estConfine(RACINE_DOSSIERS, dossier);
  if (!fs.existsSync(dossier) && !sousRacine) throw erreurChamp('dossier', `le dossier ${dossier} n’existe pas (création automatique seulement sous ${RACINE_DOSSIERS})`);
  if (toucheSecret('Read', { file_path: dossier + '/' }) || /\/\./.test(dossier)) throw erreurChamp('dossier', 'dossier interdit (caché ou secret)');
  b = { ...b, dossier };
  let profil: any = b.profil ?? {};
  let version: number | null = null;
  if (b.profil_id) {
    const p = await chargerProfil(b.profil_id);
    if (!p) throw erreurChamp('profil_id', `rôle « ${b.profil_id} » introuvable`);
    profil = { ...p.donnees, ...(b.profil ?? {}) };
    version = p.version;
    // Rôle surchargé inline : le profil fusionné doit rester un rôle valide (même schéma que l'atelier).
    if (b.profil) { const v = validerProfil(profil); if (!v.ok) throw erreurChamp('profil', `profil invalide : ${v.erreurs.slice(0, 5).join(' ; ')}`); }
  } else if (b.profil) {
    // Profil libre inline : mêmes champs et contraintes que les rôles (M1).
    const v = validerProfilLibre(b.profil);
    if (!v.ok) throw erreurChamp('profil', `profil invalide : ${v.erreurs.slice(0, 5).join(' ; ')}`);
  }
  for (const d of (profil.codex?.ecriture_en_plus ?? []) as string[]) { const r = refusEcritureEnPlus(d, os.homedir()); if (r) throw erreurChamp('profil', r); }
  if (MODELE_INTERDIT.test(JSON.stringify({ m: profil.modele ?? '', e: { ...(profil.env ?? {}), ...(b.env ?? {}) } }))) throw new Error('modèle interdit dans Staff (fable)');
  // Variables du profil (rôle ou profil libre) : même règle que celles de la mission (seul DISABLE_AUTO_MEMORY des rôles est admis).
  for (const k of Object.keys(profil.env ?? {})) if (k !== 'CLAUDE_CODE_DISABLE_AUTO_MEMORY' && !nomEnvPermis(k)) throw new Error(`variable de profil refusée : ${k}`);
  for (const k of Object.keys(profil.secrets_env ?? {})) if (!nomEnvPermis(k)) throw new Error(`variable secrète refusée : ${k}`);
  for (const f of Object.values(profil.secrets_env ?? {})) { const r = refusSecretAgent(String(f)); if (r) throw new Error(r); }
  if (b.secrets_env) profil = { ...profil, secrets_env: { ...(profil.secrets_env ?? {}), ...b.secrets_env } };
  if (b.env) profil = { ...profil, env: { ...(profil.env ?? {}), ...b.env } };
  if (b.rotation) profil = { ...profil, rotation: { ...(profil.rotation ?? {}), ...b.rotation } };
  if (sousRacine) fs.mkdirSync(dossier, { recursive: true });
  const budget = b.budget_tokens || Number(profil?.budget?.tokens_session ?? 0) || BUDGET_PAR_DEFAUT;
  const r = await sqlRaw(`INSERT INTO staff_sessions (nom, cli, machine, dossier, profil_id, profil_version, profil_json, mission, sel, equipe, projet, budget_tokens, regles_auto, suivi)
    VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
    [b.nom, profil.cli === 'codex' || profil.cli === 'grok' ? profil.cli : 'claude', b.machine, b.dossier, b.profil_id ?? null, version, JSON.stringify(profil), b.mission, nouveauSel(), b.equipe ?? null, b.projet ?? null, budget, JSON.stringify(b.regles_auto ?? []), b.suivi ?? null]);
  if (b.reveils?.length) await majSession(r.rows[0].id, { reveils: b.reveils });
  if (b.nuit) await majSession(r.rows[0].id, { nuit: b.nuit });
  if (b.veille) await majSession(r.rows[0].id, { veille: normaliserVeille(b.veille) });
  if (b.parent || b.rang) await majSession(r.rows[0].id, { parent: b.parent ?? null, rang: b.rang ?? null });
  if (b.auto_renouvellement) await majSession(r.rows[0].id, { auto_renouvellement: normaliserRenouvellement(b.auto_renouvellement) });
  const sid = r.rows[0].id;
  if (b.demarrer) await demarrer(sid, { origine: humain ? 'humain' : 'auto' }).catch((e) => majSession(sid, { derniere_erreur: e.message }));
  const v = await vueSession(sid);
  diffuser('session', v);
  return v;
}

ui.post('/sessions', asyncH(async (req, res) => {
  res.status(201).json(await creerSession(CreerSession.parse(req.body), !estOpsLocal(req)));
}));

/**
 * Renouvellement (contexte neuf) : l'ancienne session est arrêtée, renommée `<nom>-avant-<date>` et archivée ; une session neuve
 * prend le même nom, le même rôle (version COURANTE), le même dossier, la même équipe, les mêmes env et secrets_env,
 * la mission donnée suivie d'une ligne de reprise, et un compteur de budget à 0. Les messages en file pour ce nom lui reviennent.
 */
export const Renouveler = z.object({
  mission: z.string().max(20_000).optional(),
  suivi: z.string().max(300).optional(),
  budget_tokens: z.coerce.number().int().min(0).optional(),
  env: EnvSession.optional(),
  secrets_env: SecretsEnv.optional(),
  demarrer: z.boolean().default(true),
});
/** `note` : précision courte (renouvellement automatique : motif, tâches ouvertes) ajoutée à la ligne de reprise. */
export async function renouvelerSession(sid: number, b: z.infer<typeof Renouveler>, humain = false, note = '', origineAuto: 'rotation' | 'renouvellement' = 'renouvellement') {
  const ancienne = await getSession(sid);
  if (!ancienne || ancienne.archivee) throw new Error('session introuvable ou déjà archivée');
  // Automatique (rotation, veilleur) : jamais au milieu d'un tour. L'humain, lui, peut couper.
  if (!humain && estOccupee(ancienne.id)) throw new Error('tour en cours : renouvellement reporté');
  const etatAvant = ancienne.etat;
  if (estVivante(ancienne.id)) {
    await arreter(ancienne.id, 'arretee', humain ? 'humain' : origineAuto);
    for (let i = 0; i < 30 && estVivante(ancienne.id); i++) await new Promise((r) => setTimeout(r, 500));
  }
  const horodatage = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '');
  const nomArchive = `${ancienne.nom}-avant-${horodatage}`.slice(0, 60);
  await majSession(ancienne.id, { nom: nomArchive, archivee: true, etat: 'arretee', sel: nouveauSel(), arret_origine: humain ? 'humain' : origineAuto });
  await traiterNotifications(ancienne.id);
  const pj = ancienne.profil_json ?? {};
  const suiviRel = b.suivi ?? ancienne.suivi ?? null;
  const suivi = suiviRel ? (path.isAbsolute(suiviRel) ? suiviRel : path.join(ancienne.dossier, suiviRel)) : null;
  // ST-3 : « continue tes tâches ouvertes ; relis suivi-<rôle>.md » (fichier `suivi` de la session, sinon suivi-<rôle>.md du dossier).
  const reprise = ligneReprise(suivi ?? path.join(ancienne.dossier, suiviParDefaut(ancienne.nom, ancienne.equipe)), note);
  // Une seule ligne de reprise (pas d'empilement au fil des rotations).
  const missionBase = (b.mission ?? ancienne.mission).split('\n').filter((l) => !l.startsWith(DEBUT_REPRISE)).join('\n').trim();
  try {
    const v = await creerSession(CreerSession.parse({
      nom: ancienne.nom, dossier: ancienne.dossier, machine: ancienne.machine, equipe: ancienne.equipe ?? undefined, projet: ancienne.projet ?? undefined,
      profil_id: ancienne.profil_id ?? undefined, profil: ancienne.profil_id ? undefined : pj,
      mission: `${missionBase}\n\n${reprise}`, suivi: suiviRel ?? undefined, reveils: ancienne.reveils?.length ? ancienne.reveils : undefined, nuit: ancienne.nuit ?? undefined, veille: (ancienne.veille as any) ?? undefined,
      parent: ancienne.parent ?? undefined, rang: (ancienne.rang as any) ?? undefined, auto_renouvellement: (ancienne.auto_renouvellement as any) ?? undefined,
      budget_tokens: b.budget_tokens ?? Number(ancienne.budget_tokens),
      env: Object.fromEntries(Object.entries({ ...(pj.env ?? {}), ...(b.env ?? {}) }).filter(([k]) => !NOM_ENV_INTERDIT.test(k))) as Record<string, string>,
      secrets_env: { ...(pj.secrets_env ?? {}), ...(b.secrets_env ?? {}) },
      // Rotation propre à la session (ST-5) gardée au renouvellement (le rôle est rechargé dans sa version courante).
      rotation: pj.rotation && typeof pj.rotation === 'object' ? RotationSchema.parse(Object.fromEntries(Object.entries(pj.rotation).filter(([k]) => ['seuil_contexte', 'max_par_jour', 'plafond_tokens_lignee'].includes(k)))) : undefined,
      regles_auto: ancienne.regles_auto, demarrer: b.demarrer,
    }), humain);
    await journaliser(ancienne.id, 'systeme', { texte: `session renouvelée : remplacée par une session neuve (#${(v as any).id}) du même nom` });
    diffuser('sessions', await vueSessions());
    return { ancienne: nomArchive, nouvelle: v };
  } catch (e: any) {
    // État antérieur restauré. Une session qui tournait a été arrêtée pour le renouvellement : elle passe en « erreur »
    // (visible, et détectée par le veilleur si elle a du travail ouvert), jamais un état vivant sans processus.
    const etat = ETATS_VIVANTS.has(etatAvant) ? 'erreur' : etatAvant;
    await majSession(ancienne.id, { nom: ancienne.nom, archivee: false, etat, derniere_erreur: `renouvellement impossible : ${String(e?.message || e).slice(0, 500)}` });
    await journaliser(ancienne.id, 'erreur', { texte: `renouvellement impossible : ${e?.message || e}` }).catch(() => undefined);
    diffuser('sessions', await vueSessions());
    throw e;
  }
}
ui.post('/sessions/:id/renouveler', asyncH(async (req, res) => {
  res.status(201).json(await renouvelerSession(id(req), Renouveler.parse(req.body ?? {}), !estOpsLocal(req)));
}));
definirRenouvellement(async (sid, note) => {
  const r = await renouvelerSession(sid, Renouveler.parse({}), false, note ?? '', note === undefined ? 'rotation' : 'renouvellement');
  return { id: Number((r.nouvelle as any)?.id) };
});

export const MajSession = z.object({
  budget_tokens: z.coerce.number().int().min(0).optional(),
  regles_auto: z.array(z.string().max(200)).max(100).optional(),
  mission: z.string().max(20_000).optional(),
  equipe: z.string().max(40).nullable().optional(),
  projet: z.string().max(80).nullable().optional(),
  tache_courante: z.string().max(20).nullable().optional(),
  reveils: z.array(z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/)).max(48).optional(),
  nuit: NuitSchema.nullable().optional(),
  veille: VeilleSchema.nullable().optional(),
  parent: NomSession.nullable().optional(),
  rang: z.enum(RANGS).nullable().optional(),
  auto_renouvellement: RenouvSchema.nullable().optional(),
  /** Fusionnés dans le profil figé de la session ; pris en compte au prochain démarrage (pause puis reprise). */
  secrets_env: SecretsEnv.optional(),
  env: EnvSession.optional(),
  /** Rotation de contexte (ST-5), fusionnée dans le profil figé ; lue à chaque fin de tour (effet immédiat). */
  rotation: RotationSchema.optional(),
});
ui.patch('/sessions/:id', asyncH(async (req, res) => {
  const { secrets_env, env, rotation, ...champs } = MajSession.parse(req.body);
  if (secrets_env || env || rotation) {
    const s0 = await getSession(id(req));
    if (!s0) throw new Error('session inconnue');
    const p = { ...s0.profil_json };
    if (secrets_env) p.secrets_env = { ...(p.secrets_env ?? {}), ...secrets_env };
    if (env) p.env = { ...(p.env ?? {}), ...env };
    if (rotation) p.rotation = { ...(p.rotation ?? {}), ...rotation };
    (champs as any).profil_json = p;
  }
  if (champs.veille !== undefined) (champs as any).veille = normaliserVeille(champs.veille);
  if (champs.auto_renouvellement !== undefined) (champs as any).auto_renouvellement = normaliserRenouvellement(champs.auto_renouvellement);
  if (champs.parent) {
    const s0 = await getSession(id(req));
    if (champs.parent === s0?.nom) throw erreurChamp('parent', 'une session ne peut pas être son propre parent');
  }
  await majSession(id(req), champs as any);
  const v = await vueSession(id(req));
  diffuser('session', v);
  res.json(v);
}));
