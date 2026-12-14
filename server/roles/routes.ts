/*
 * @id     staff.roles.routes
 * @do     exposer_api_roles
 * @role   orchestration
 * @layer  infra
 * @human  Staff : API /api/roles (atelier de rôles) — liste, CRUD versionné, historique, retour arrière, duplication, aperçu de lancement, catalogue machine, import/export.
 */
import { Router } from 'express';
import { z } from 'zod';
import { requireStaff } from '../staff/auth';
import { parseBody, badRequest } from '../lib/http';
import { dupliquerProfil, estimerTokens, validerProfil } from '../../shared/roles/profil';
import { construireLancement, COMMUN_DEFAUT } from '../../shared/roles/lancement';
import {
  listerRoles, lireRole, creerRole, modifierRole, historiqueRole, lireVersion,
  restaurerRole, archiverRole, importerRoles,
} from './store';
import { catalogue } from './catalogue';

const router = Router();
router.use('/api/roles', requireStaff);

const idValide = (brut: unknown) => {
  const id = String(brut ?? '');
  if (!/^[a-z0-9][a-z0-9-]{1,47}$/.test(id)) throw badRequest('Identifiant de rôle invalide');
  return id;
};
const entier = (brut: unknown) => {
  const n = Number(brut);
  if (!Number.isInteger(n) || n < 1) throw badRequest('Numéro de version invalide');
  return n;
};

router.get('/api/roles', async (req, res) => {
  res.json(await listerRoles(req.query.archives === '1'));
});

router.get('/api/roles/catalogue', (req, res) => {
  res.json(catalogue(String(req.query.machine || 'srv')));
});

router.get('/api/roles/export', async (_req, res) => {
  const liste = await listerRoles(false);
  const profils = await Promise.all(liste.map(r => lireRole(r.id).then(x => x.profil)));
  res.setHeader('Content-Disposition', 'attachment; filename="staff-roles.json"');
  res.json({ $schema: 'staff.roles-export/1', commun: COMMUN_DEFAUT, profils });
});

const importSchema = z.object({ profils: z.array(z.unknown()).min(1).max(200) });
router.post('/api/roles/import', async (req, res) => {
  const corps = Array.isArray(req.body) ? { profils: req.body } : req.body?.$schema === 'staff.profil/1' ? { profils: [req.body] } : req.body;
  const { profils } = parseBody(importSchema, corps);
  res.json(await importerRoles(profils));
});

router.post('/api/roles', async (req, res) => {
  res.status(201).json(await creerRole(req.body));
});

/** Valide sans enregistrer (pour l'éditeur) et rend l'aperçu de lancement. */
const apercuSchema = z.object({ profil: z.unknown(), mission: z.string().max(20000).default(''), projet: z.string().max(120).nullish() });
router.post('/api/roles/apercu', (req, res) => {
  const { profil, mission, projet } = parseBody(apercuSchema, req.body);
  const v = validerProfil(profil);
  if (!v.ok) { res.json({ ok: false, erreurs: v.erreurs }); return; }
  const lancement = construireLancement(v.profil, { texte: mission, projet: projet ?? null });
  res.json({ ok: true, lancement, tokens_consigne: estimerTokens(lancement.consigne) });
});

router.get('/api/roles/:id', async (req, res) => {
  res.json(await lireRole(idValide(req.params.id)));
});

router.get('/api/roles/:id/fichier', async (req, res) => {
  const { profil } = await lireRole(idValide(req.params.id));
  res.setHeader('Content-Disposition', `attachment; filename="${profil.id}.json"`);
  res.type('application/json').send(`${JSON.stringify(profil, null, 2)}\n`);
});

const majSchema = z.object({ profil: z.unknown(), version: z.number().int().min(1), note: z.string().max(300).default('') });
router.put('/api/roles/:id', async (req, res) => {
  const { profil, version, note } = parseBody(majSchema, req.body);
  res.json(await modifierRole(idValide(req.params.id), profil, version, note));
});

const dupSchema = z.object({ id: z.string(), nom: z.string().min(1).max(80).optional() });
router.post('/api/roles/:id/dupliquer', async (req, res) => {
  const { id, nom } = parseBody(dupSchema, req.body);
  const { profil } = await lireRole(idValide(req.params.id));
  res.status(201).json(await creerRole(dupliquerProfil(profil, idValide(id), nom), `copie de ${profil.id} v${profil.version}`));
});

router.post('/api/roles/:id/archiver', async (req, res) => {
  await archiverRole(idValide(req.params.id), req.body?.archive !== false);
  res.json({ ok: true });
});

router.get('/api/roles/:id/historique', async (req, res) => {
  res.json(await historiqueRole(idValide(req.params.id)));
});

router.get('/api/roles/:id/versions/:version', async (req, res) => {
  res.json(await lireVersion(idValide(req.params.id), entier(req.params.version)));
});

router.post('/api/roles/:id/restaurer', async (req, res) => {
  res.json(await restaurerRole(idValide(req.params.id), entier(req.body?.version)));
});

export default router;
