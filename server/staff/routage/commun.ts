/*
 * @id     staff.routes.commun
 * @do     fournir_outils_routes
 * @role   utilitaire
 * @layer  api
 * @human  Staff, routes : routeur de l'interface humaine (/api/staff) et aides communes (id, erreurs lisibles en français).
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


export const ui = Router();

export const id = (req: Request) => Number(req.params.id);
/** Erreurs en français lisible : une ZodError donne un message par champ (`champs`), jamais le JSON brut des issues. */
export const asyncH = (fn: (req: Request, res: Response) => Promise<unknown>) => (req: Request, res: Response) => {
  fn(req, res).catch((e) => {
    if (e instanceof z.ZodError) { const t = traduireIssues(e.issues as any); res.status(400).json({ error: t.message, champs: t.champs }); return; }
    res.status(400).json({ error: e.message, ...(e.champ ? { champs: { [e.champ]: e.message } } : {}) });
  });
};
/** Erreur attachée à un champ du formulaire. */
export const erreurChamp = (champ: string, message: string) => Object.assign(new Error(message), { champ });
