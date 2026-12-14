/*
 * @id     cmscore.lib_permissions
 * @do     effective_role
 * @role   orchestration
 * @layer  infra
 * @human  lib serveur — module « permissions ».
 */
import type { Request, RequestHandler } from 'express';
import { can, SOLO_ROLE, type Permission, type Role } from '../../shared/capabilities';
import { readFeatureFlags } from '../routes/settings';

/**
 * Rôle effectif du porteur de la requête.
 *
 * Quand le module « users » est éteint, le site n'a qu'un compte d'administration :
 * lui accorder le rôle propriétaire évite qu'un projet mono-utilisateur se retrouve
 * bridé par un rôle hérité d'une base où le module avait été activé puis coupé.
 */
export function effectiveRole(req: Request): Role {
  if (!req.session?.admin) return 'viewer';
  if (!readFeatureFlags().users) return SOLO_ROLE;
  return (req.session.admin.role as Role) || SOLO_ROLE;
}

/** Le porteur de la requête a-t-il cette permission ? */
export function hasPermission(req: Request, permission: Permission): boolean {
  return !!req.session?.admin && can(effectiveRole(req), permission);
}

/**
 * Middleware : exige une permission. À monter APRÈS requireAuth
 * (401 = pas connecté, 403 = connecté mais rôle insuffisant).
 */
export function requirePermission(permission: Permission): RequestHandler {
  return async (req, res, next) => {
    if (!req.session?.admin) { res.status(401).json({ error: 'Unauthorized' }); return; }
    if (!hasPermission(req, permission)) {
      res.status(403).json({ error: `Votre rôle ne permet pas cette action (${permission}).` });
      return;
    }
    next();
  };
}
