/*
 * @id     cmscore.routes_users
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « users ».
 */
import { Router } from 'express';
import { hashPassword, verifyPassword, strongPassword, passwordIssue } from '../lib/password';
import { z } from 'zod';
import { eq, and, ne, asc, sql } from 'drizzle-orm';
import { db, one } from '../db/client';
import { admins } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { parseBody, parseId, notFound, conflict, badRequest } from '../lib/http';
import { requireFeature } from './settings';
import { ROLES, type Role } from '../../shared/capabilities';

const router = Router();
// Lire la liste ne demande que d'être connecté (un éditeur doit pouvoir voir qui est
// dans l'équipe) ; toute écriture exige la permission users.manage.
const guard = [requireAuth, requireFeature('users')] as const;
const manage = [...guard, requirePermission('users.manage')] as const;

// Le hash n'est jamais renvoyé, même à un propriétaire.
const PUBLIC_COLS = {
  id: admins.id, username: admins.username, display_name: admins.display_name,
  email: admins.email, role: admins.role, active: admins.active,
  created_at: admins.created_at, last_login_at: admins.last_login_at,
};

const roleEnum = z.enum(ROLES.map(r => r.key) as [Role, ...Role[]]);

const createSchema = z.object({
  username: z.string().min(3).max(60).regex(/^[a-zA-Z0-9._-]+$/, 'Lettres, chiffres, point, tiret et souligné uniquement.'),
  display_name: z.string().max(120).default(''),
  email: z.string().max(200).default(''),
  role: roleEnum,
  active: z.coerce.number().min(0).max(1).default(1),
  password: strongPassword.pipe(z.string().max(200)),
});

const updateSchema = createSchema.extend({
  password: z.string().max(200).optional(), // vide = mot de passe inchangé
});

/** Nombre de propriétaires actifs — un site doit toujours en garder au moins un. */
async function activeOwners(exceptId?: number): Promise<number> {
  const where = exceptId
    ? and(eq(admins.role, 'owner'), eq(admins.active, 1), ne(admins.id, exceptId))
    : and(eq(admins.role, 'owner'), eq(admins.active, 1));
  const row = await one(db.select({ n: sql<number>`COUNT(*)` }).from(admins).where(where));
  return row?.n ?? 0;
}

/** Empêche de se retirer soi-même le dernier accès de gestion. */
async function assertOwnerRemains(targetId: number, nextRole: Role, nextActive: number): Promise<void> {
  const current = await one(db.select().from(admins).where(eq(admins.id, targetId)));
  if (!current) throw notFound('Compte introuvable');
  const stillOwner = nextRole === 'owner' && nextActive === 1;
  if (current.role === 'owner' && current.active === 1 && !stillOwner && await activeOwners(targetId) === 0) {
    throw conflict('Impossible : ce compte est le dernier propriétaire actif du site.');
  }
}

router.get('/api/admin/users', ...guard, async (_req, res) => {
  res.json(await db.select(PUBLIC_COLS).from(admins).orderBy(asc(admins.id)));
});

/** Catalogue des rôles et de leurs permissions, pour l'écran de gestion. */
router.get('/api/admin/roles', ...guard, async (_req, res) => {
  res.json(ROLES);
});

router.post('/api/admin/users', ...manage, async (req, res) => {
  const data = parseBody(createSchema, req.body);
  if (await one(db.select().from(admins).where(eq(admins.username, data.username)))) {
    throw conflict('Cet identifiant est déjà pris.');
  }
  const row = await one(db.insert(admins).values({
    username: data.username,
    password_hash: hashPassword(data.password),
    display_name: data.display_name || data.username,
    email: data.email,
    role: data.role,
    active: data.active,
  }).returning(PUBLIC_COLS));
  res.status(201).json(row);
});

router.put('/api/admin/users/:id', ...manage, async (req, res) => {
  const id = parseId(String(req.params.id));
  const data = parseBody(updateSchema, req.body);
  await assertOwnerRemains(id, data.role, data.active);

  const clash = await one(db.select().from(admins).where(eq(admins.username, data.username)));
  if (clash && clash.id !== id) throw conflict('Cet identifiant est déjà pris.');

  const patch: Record<string, unknown> = {
    username: data.username,
    display_name: data.display_name || data.username,
    email: data.email,
    role: data.role,
    active: data.active,
  };
  const password = (data.password || '').trim();
  if (password) {
    const issue = passwordIssue(password);
    if (issue) throw badRequest(issue);
    patch.password_hash = hashPassword(password);
  }

  const row = await one(db.update(admins).set(patch).where(eq(admins.id, id)).returning(PUBLIC_COLS));
  if (!row) throw notFound('Compte introuvable');

  // Le compte modifié peut être celui de la session en cours : on y reflète le
  // nouveau rôle immédiatement, sinon l'utilisateur garderait ses anciens droits
  // jusqu'à sa prochaine connexion.
  if (req.session.admin?.id === id) {
    req.session.admin = { id, username: row.username, role: row.role as Role, display_name: row.display_name };
  }
  res.json(row);
});

router.delete('/api/admin/users/:id', ...manage, async (req, res) => {
  const id = parseId(String(req.params.id));
  if (req.session.admin?.id === id) throw conflict('Vous ne pouvez pas supprimer votre propre compte.');
  await assertOwnerRemains(id, 'viewer', 0);
  await db.delete(admins).where(eq(admins.id, id));
  res.json({ ok: true });
});

/** Changement de son propre mot de passe — accessible à tout compte connecté. */
const passwordSchema = z.object({
  current: z.string().min(1),
  // Même politique que partout ailleurs (longueur, lettre + chiffre, liste noire).
  next: strongPassword.pipe(z.string().max(200)),
});

router.post('/api/admin/account/password', requireAuth, async (req, res) => {
  const data = parseBody(passwordSchema, req.body);
  const id = req.session.admin!.id;
  const me = await one(db.select().from(admins).where(eq(admins.id, id)));
  if (!me || !verifyPassword(data.current, me.password_hash)) {
    throw badRequest('Mot de passe actuel incorrect.');
  }
  await db.update(admins).set({ password_hash: hashPassword(data.next) }).where(eq(admins.id, id));
  res.json({ ok: true });
});

export default router;
