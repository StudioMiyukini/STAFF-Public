/*
 * @id     staff.routes
 * @do     exposer_api_staff
 * @role   api
 * @layer  interface
 * @human  Staff : API de l'interface (/api/staff, humain + TOTP) et API des agents (/v1, jeton de session, réponses texte minimales pour `eq`).
 */
import { DEBUT_REPRISE, ligneReprise, suiviParDefaut } from './consigne';
import { configEquipe, definirEquipe, definirRenouvellementEquipe, cocherObjectif, journalVeille, passageVeille, vueArbre } from './veille';
import { normaliserVeille, normaliserRenouvellement } from './veilleur';
import express, { Router, type Request, type Response } from 'express';
import { enregistrerRecu, cheminRecu, mimeDe, TAILLE_MAX_IMAGE } from './recus';
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { sqlRaw } from '../db/client';
import { ROOT_DIR } from '../env';
import { lireDevlog, pageDevlog } from './devlog';
import { requireStaff, requireStaffSansMdp, requireAgent, masquerSecrets, STAFF_HOME } from './auth';
import { getSession, getSessionParNom, majSession, listeSessions } from './db';
import {
  abonnerUi, diffuser, notifier, demarrer, arreter, interrompre, parlerHumain, parlerSysteme, pauseGenerale, traiterNotifications, razBudget, equipeDe, definirRenouvellement, emettre, creerTache, majTache, oreillesUrgentes,
  vueSession, vueSessions, relaisConnectes, estVivante, estOccupee, ETATS_VIVANTS, nouveauSel, journaliser, dort, etatQuota, ligneQuota, estManuel, revenirFullAuto,
} from './hub';
import { emettreDeTroupe } from './hub';
import { assurerJetonServiceTroupe, routeurServiceTroupe } from './service-troupe';
import { deciderPermission, enManuel, toucheSecret, resumeDemande, reglePropre } from './permissions';
import { pourcentMax, SEUIL_MANUEL, type Fournisseur } from './quota';
import { normaliserNom, traduireIssues } from '../../shared/saisie';
import { RANGS } from '../../shared/arbre';
import { estConfine, refusEcritureEnPlus } from '../../shared/confinement';
import os from 'node:os';
import { PRIOS, neutraliserProvenance } from './protocole';
import { MODELE_INTERDIT, validerProfil, validerProfilLibre } from '../../shared/roles/profil';
import { NOM_ENV_INTERDIT, nomEnvPermis } from '../../shared/env-noms';
import { ecrireEtats } from './etat';
import { abonner, clePublique, pousser } from './push';
import { assurerJetonOps, estOpsLocal, estBoucleLocaleDirecte } from './ops';
import { refusSecretAgent, assurerListeSecretsAgents } from './secrets-agents';
import { joindre, cibleCapture, capturer, cheminsReseau } from './pieces';
import { ROLE_PERMISSIONS } from '../../shared/types';
import { gardeConnexion, suivreChangementMdp, surfacesApi } from './garde-connexion';
import { interditsPour, listeInterdits, invaliderInterdits, validerInterdit } from './interdits';

import { ui, id } from './routage/commun';
import { v1 } from './routage/agents';
// Modules qui enregistrent leurs routes sur « ui » à l'import.
import './routage/interface';
import './routage/veilleur';
export { reevaluerAttentes } from './routage/veilleur';

const router = Router();
// Sans Cloudflare Access : surfaces publiques du socle fermées, connexion gardée, changement de mot de passe suivi.
router.use('/api', surfacesApi);
assurerJetonOps();
assurerListeSecretsAgents();
// Exploitation locale : l'interface (capture, contrôle) se croit connectée en propriétaire, sans session.
router.get('/api/auth/me', (req, res, next) => {
  if (!estOpsLocal(req)) { next(); return; }
  res.json({ id: 0, username: 'ops-local', display_name: 'Exploitation locale', role: 'owner', permissions: ROLE_PERMISSIONS.owner ?? [] });
});
router.use(['/api/auth/login', '/api/auth/2fa/verify'], gardeConnexion);
router.use('/api/admin/account/password', requireStaffSansMdp, suivreChangementMdp); // connexion + TOTP + inactivité
// Page publique (racine) : HTML statique, sans session, sans JS ni cookie. La tour de contrôle reste sur /admin/staff.
const DOSSIER_PRESENTATION = path.resolve(ROOT_DIR, 'presentation');
router.use('/presentation', express.static(DOSSIER_PRESENTATION, { index: false, maxAge: '1h', dotfiles: 'deny' }));
router.get('/devlog', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=60');
  res.type('html').send(pageDevlog(lireDevlog()));
});
router.get('/robots.txt', (_req, res) => { res.type('text/plain'); res.sendFile(path.join(DOSSIER_PRESENTATION, 'robots.txt')); });
router.get('/', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.sendFile(path.join(DOSSIER_PRESENTATION, 'index.html'), (e) => { if (e && !res.headersSent) res.redirect(302, '/admin/staff'); });
});
// Pages d'admin du socle (fermées côté API) : redirigées vers la tour de contrôle.
router.get(/^\/admin(\/.*)?$/, (req, res, next) => {
  if (/^\/admin\/(staff|roles|login)(\/|$)/.test(req.path)) { next(); return; }
  res.redirect(302, '/admin/staff');
});
router.use('/api/staff', requireStaff, ui);

router.use('/v1', (req, res, next) => {
  if (estBoucleLocaleDirecte(req.socket.remoteAddress, req.headers as Record<string, unknown>)) { next(); return; }
  res.status(404).type('text/plain').send('introuvable');
});
router.use('/v1', v1);
export default router;
