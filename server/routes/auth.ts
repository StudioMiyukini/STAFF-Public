/*
 * @id     cmscore.routes_auth
 * @do     router
 * @role   securite
 * @layer  infra
 * @human  route serveur — module « auth ».
 */
import { Router } from 'express';
import { hashPassword, verifyPassword, loginCheck } from '../lib/password';
import { z } from 'zod';
import { eq, sql } from 'drizzle-orm';
import { db, one, sqlRaw } from '../db/client';
import { admins } from '../db/schema';
import { isAuthed, requireAuth } from '../lib/auth';
import { effectiveRole } from '../lib/permissions';
import { rateLimit } from '../lib/rate-limit';
import { generateTotpSecret, otpauthUri, generateBackupCodes, pasTotp, pasNeuf } from '../lib/totp';

/**
 * Anti-rejeu TOTP (B7) : consomme le pas reconnu pour ce compte, de façon atomique (deux requêtes simultanées
 * avec le même code : une seule passe). Faux si le code est faux, ou si ce pas (ou un plus récent) a déjà servi.
 */
async function consommerCodeTotp(adminId: number, code: string, secret: string, dernier: number | null | undefined): Promise<boolean> {
  const pas = pasTotp(code, secret);
  if (!pasNeuf(pas, dernier)) return false;
  const r = await sqlRaw('UPDATE admins SET totp_dernier_pas = $2 WHERE id = $1 AND totp_dernier_pas < $2', [adminId, pas]);
  return (r.rowCount ?? 0) > 0;
}

/** Modification du TOTP (M2) : mot de passe ET code TOTP courant. Renvoie le message d'erreur, ou null. */
async function verifierMdpEtTotp(admin: typeof admins.$inferSelect, password: unknown, code: unknown): Promise<string | null> {
  if (typeof password !== 'string' || !password || !verifyPassword(password, admin.password_hash)) return 'Mot de passe invalide';
  if (typeof code !== 'string' || !(await consommerCodeTotp(admin.id, code.replace(/\s/g, ''), admin.totp_secret, admin.totp_dernier_pas))) return 'Code TOTP actuel invalide (ou déjà utilisé)';
  return null;
}
import { readThemeSettings } from './settings';
import { ROLE_PERMISSIONS, type AdminSession } from '../../shared/types';

const router = Router();

/** Établit la session admin (anti-fixation : régénère l'identifiant de session). */
function establishSession(req: Parameters<Parameters<typeof router.post>[1]>[0], res: any, admin: typeof admins.$inferSelect) {
  const session: AdminSession = {
    id: admin.id,
    username: admin.username,
    role: (admin.role as AdminSession['role']) || 'owner',
    display_name: admin.display_name || admin.username,
  };
  req.session.regenerate((err) => {
    if (err) { res.status(500).json({ error: 'Erreur de session' }); return; }
    req.session.admin = session;
    req.session.save(() => res.json(session));
  });
}

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: 'Trop de tentatives de connexion. Réessaie dans quelques minutes.' });

const loginSchema = z.object({
  username: z.string().min(1),
  password: z.string().min(1),
});

router.post('/api/auth/login', loginLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Invalid payload' }); return; }
  const { username, password } = parsed.data;
  const admin = await one(db.select().from(admins).where(eq(admins.username, username)));
  // Un compte désactivé est traité comme inexistant : même message, même délai (bcrypt
  // est exécuté dans tous les cas, contre un hash factice sans compte), pour ne pas
  // révéler quels identifiants existent.
  const check = loginCheck(password, admin?.password_hash);
  if (!admin || !check.ok || admin.active !== 1) {
    res.status(401).json({ error: 'Identifiants invalides' });
    return;
  }
  // Hash hérité (moins de tours, ou pas encore poivré) : refait maintenant que le clair est connu.
  if (check.upgrade) {
    await db.update(admins).set({ password_hash: hashPassword(password) }).where(eq(admins.id, admin.id));
  }
  // Deuxième facteur : mot de passe validé, mais on n'ouvre pas encore la session.
  if (admin.totp_enabled === 1 && admin.totp_secret) {
    req.session.pending2fa = admin.id;
    req.session.pending2faAt = Date.now();
    req.session.save(() => res.json({ twoFactorRequired: true }));
    return;
  }
  await db.update(admins).set({ last_login_at: new Date().toISOString() }).where(eq(admins.id, admin.id));
  establishSession(req, res, admin);
});

// ===== 2FA : deuxième étape de connexion (code TOTP ou code de secours) =====
const PENDING_2FA_TTL_MS = 5 * 60 * 1000;
const twoFaSchema = z.object({ code: z.string().min(6).max(11) });
router.post('/api/auth/2fa/verify', loginLimiter, async (req, res) => {
  const pendingId = req.session.pending2fa;
  // L'étape 2FA expire : un mot de passe validé ne reste pas « à moitié connecté » indéfiniment.
  if (pendingId && Date.now() - (req.session.pending2faAt || 0) > PENDING_2FA_TTL_MS) {
    delete req.session.pending2fa;
    delete req.session.pending2faAt;
    res.status(401).json({ error: 'Connexion expirée, recommence.' });
    return;
  }
  if (!pendingId) { res.status(401).json({ error: 'Aucune connexion en attente' }); return; }
  const parsed = twoFaSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Code invalide' }); return; }
  const code = parsed.data.code.replace(/\s/g, '');
  const admin = await one(db.select().from(admins).where(eq(admins.id, pendingId)));
  if (!admin || admin.active !== 1 || admin.totp_enabled !== 1) { res.status(401).json({ error: 'Identifiants invalides' }); return; }

  let ok = await consommerCodeTotp(admin.id, code, admin.totp_secret, admin.totp_dernier_pas);
  // Repli : un code de secours (à usage unique) est consommé s'il correspond.
  if (!ok && admin.totp_backup_codes) {
    const hashes: string[] = JSON.parse(admin.totp_backup_codes || '[]');
    const idx = hashes.findIndex(h => verifyPassword(code, h));
    if (idx >= 0) { ok = true; hashes.splice(idx, 1); await db.update(admins).set({ totp_backup_codes: JSON.stringify(hashes) }).where(eq(admins.id, admin.id)); }
  }
  if (!ok) { res.status(401).json({ error: 'Code invalide' }); return; }

  delete req.session.pending2fa;
  delete req.session.pending2faAt;
  await db.update(admins).set({ last_login_at: new Date().toISOString() }).where(eq(admins.id, admin.id));
  establishSession(req, res, admin);
});

// ===== 2FA : enrôlement / gestion (compte déjà connecté) =====
router.get('/api/auth/2fa/status', requireAuth, async (req, res) => {
  const admin = await one(db.select().from(admins).where(eq(admins.id, req.session.admin!.id)));
  res.json({ enabled: admin?.totp_enabled === 1 });
});

/** Génère un secret d'enrôlement (stocké en session, pas encore actif) + l'URI otpauth. */
router.post('/api/auth/2fa/setup', requireAuth, async (req, res) => {
  const secret = generateTotpSecret();
  req.session.pendingTotpSetup = secret;
  const issuer = readThemeSettings().brandName || 'CMS-CORE';
  req.session.save(() => res.json({ secret, uri: otpauthUri(secret, req.session.admin!.username, issuer) }));
});

/** Active le 2FA après vérification d'un premier code ; renvoie les codes de secours (affichés une seule fois). */
router.post('/api/auth/2fa/enable', requireAuth, async (req, res) => {
  const secret = req.session.pendingTotpSetup;
  const parsed = twoFaSchema.safeParse(req.body);
  if (!secret) { res.status(400).json({ error: 'Aucun enrôlement en cours' }); return; }
  const pasNouveau = parsed.success ? pasTotp(parsed.data.code.replace(/\s/g, ''), secret) : null;
  if (pasNouveau === null) { res.status(400).json({ error: 'Code incorrect' }); return; }
  // Remplacement d'un TOTP actif (M2) : mot de passe + code de l'ANCIEN secret exigés.
  const actuel = await one(db.select().from(admins).where(eq(admins.id, req.session.admin!.id)));
  if (!actuel) { res.status(401).json({ error: 'Compte introuvable' }); return; }
  if (actuel.totp_enabled === 1) {
    const refus = await verifierMdpEtTotp(actuel, req.body?.password, req.body?.code_actuel);
    if (refus) { res.status(401).json({ error: refus }); return; }
  }
  const backupCodes = generateBackupCodes();
  const hashed = JSON.stringify(backupCodes.map(c => hashPassword(c)));
  await db.update(admins).set({ totp_secret: secret, totp_enabled: 1, totp_backup_codes: hashed, totp_dernier_pas: pasNouveau }).where(eq(admins.id, req.session.admin!.id));
  delete req.session.pendingTotpSetup;
  res.json({ enabled: true, backupCodes });
});

/** Désactive le 2FA après vérification du mot de passe ET du code TOTP courant (M2). */
const disableSchema = z.object({ password: z.string().min(1), code: z.string().min(6).max(11) });
router.post('/api/auth/2fa/disable', requireAuth, async (req, res) => {
  const parsed = disableSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Mot de passe et code TOTP actuel requis' }); return; }
  const admin = await one(db.select().from(admins).where(eq(admins.id, req.session.admin!.id)));
  if (!admin) { res.status(401).json({ error: 'Mot de passe invalide' }); return; }
  const refus = await verifierMdpEtTotp(admin, parsed.data.password, parsed.data.code);
  if (refus) { res.status(401).json({ error: refus }); return; }
  await db.update(admins).set({ totp_secret: '', totp_enabled: 0, totp_backup_codes: '', totp_dernier_pas: 0 }).where(eq(admins.id, admin.id));
  res.json({ enabled: false });
});

router.post('/api/auth/logout', async (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

// ===== Sessions actives : voir & révoquer les appareils connectés =====
router.get('/api/auth/sessions', requireAuth, async (req, res) => {
  const meId = req.session.admin!.id;
  const { rows } = await db.execute<{ sid: string; data: string; expires: string }>(sql`SELECT sid, data, expires FROM sessions`);
  const out: { sid: string; current: boolean; expires: number }[] = [];
  for (const r of rows) {
    try { const d = JSON.parse(r.data); if (d?.admin?.id === meId) out.push({ sid: r.sid, current: r.sid === req.sessionID, expires: Number(r.expires) }); } catch { /* session non-admin */ }
  }
  out.sort((a, b) => (a.current ? -1 : 0) - (b.current ? -1 : 0));
  res.json(out);
});
/** Révoque une session (uniquement parmi les siennes). */
router.delete('/api/auth/sessions/:sid', requireAuth, async (req, res) => {
  const meId = req.session.admin!.id;
  const { rows } = await db.execute<{ data: string }>(sql`SELECT data FROM sessions WHERE sid = ${req.params.sid}`);
  let ownedByMe = false;
  try { ownedByMe = rows[0] && JSON.parse(rows[0].data)?.admin?.id === meId; } catch { ownedByMe = false; }
  if (!ownedByMe) { res.status(404).json({ error: 'Session introuvable' }); return; }
  await db.execute(sql`DELETE FROM sessions WHERE sid = ${req.params.sid}`);
  res.json({ ok: true });
});

/** Identité de la session + rôle et permissions effectifs (le front masque ce qui est interdit). */
router.get('/api/auth/me', async (req, res) => {
  if (!isAuthed(req)) { res.status(401).json({ error: 'Not authenticated' }); return; }
  const role = effectiveRole(req);
  res.json({ ...req.session.admin, role, permissions: ROLE_PERMISSIONS[role] ?? [] });
});

export default router;
