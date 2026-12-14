/*
 * @id     staff.auth
 * @do     proteger_api_staff
 * @role   securite
 * @layer  infra
 * @human  Staff : accès humain (admin + TOTP actif obligatoire), jetons d'agent par session (EQ_TOKEN), jeton du relais par machine.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';
import { sqlRaw } from '../db/client';
import { SESSION_SECRET } from '../env';
import { getSession, type SessionRow } from './db';
import { doitChangerMdp } from './garde-connexion';
import { estOpsLocal } from './ops';

/** Dossier d'état local de Staff (jetons de relais, réglages de session). */
export const STAFF_HOME = process.env.STAFF_HOME || path.join(os.homedir(), '.local', 'share', 'staff');

const cacheTotp = new Map<number, { ok: boolean; t: number }>();

declare module 'express-session' {
  interface SessionData { staffActivite?: number }
}

/** Inactivité tolérée (§14.1) : 30 min sur PC (oubli de déconnexion), 12 h sur téléphone. Surchargeable par l'environnement. */
export const INACTIVITE_PC_MS = Number(process.env.STAFF_INACTIVITE_PC_MIN || 30) * 60_000;
export const INACTIVITE_MOBILE_MS = Number(process.env.STAFF_INACTIVITE_MOBILE_MIN || 720) * 60_000;
export function delaiInactivite(userAgent: string | undefined): number {
  return /Android|iPhone|iPad|iPod|Mobile/i.test(userAgent || '') ? INACTIVITE_MOBILE_MS : INACTIVITE_PC_MS;
}

/**
 * Humain : admin connecté ET second facteur (TOTP) activé. Sans TOTP → 403 `totp_requis`.
 * Expiration : seules les actions (requêtes autres que GET, dont POST /api/staff/presence envoyé par l'interface
 * sur clic ou frappe) comptent comme activité ; le flux temps réel et les lectures automatiques ne la prolongent pas.
 */
export async function requireStaff(req: Request, res: Response, next: NextFunction): Promise<void> {
  return gardeStaff(req, res, next, true);
}

/** Comme requireStaff, sans le contrôle « mot de passe à choisir » (pour la route qui le lève). */
export async function requireStaffSansMdp(req: Request, res: Response, next: NextFunction): Promise<void> {
  return gardeStaff(req, res, next, false);
}

async function gardeStaff(req: Request, res: Response, next: NextFunction, controleMdp: boolean): Promise<void> {
  // Exploitation locale (jeton en en-tête, boucle locale directe) : ni connexion, ni TOTP, ni limiteur.
  if (estOpsLocal(req)) { next(); return; }
  const admin = req.session?.admin;
  if (!admin) { res.status(401).json({ error: 'Connexion requise' }); return; }
  const maintenant = Date.now();
  const derniere = req.session.staffActivite ?? maintenant;
  if (maintenant - derniere > delaiInactivite(req.headers['user-agent'])) {
    req.session.destroy(() => res.status(401).json({ error: 'inactivite', message: 'Session fermée après inactivité. Reconnecte-toi.' }));
    return;
  }
  if (req.session.staffActivite === undefined || req.method !== 'GET') req.session.staffActivite = maintenant;
  const c = cacheTotp.get(admin.id);
  let ok = c && Date.now() - c.t < 30_000 ? c.ok : undefined;
  if (ok === undefined) {
    const r = await sqlRaw('SELECT totp_enabled FROM admins WHERE id = $1 AND active = 1', [admin.id]);
    ok = r.rows[0]?.totp_enabled === 1;
    cacheTotp.set(admin.id, { ok, t: Date.now() });
  }
  if (!ok) { res.status(403).json({ error: 'totp_requis', message: 'Active la double authentification (TOTP) pour utiliser Staff.' }); return; }
  if (controleMdp && await doitChangerMdp(admin.id)) { res.status(403).json({ error: 'mdp_requis', message: 'Choisis ton mot de passe avant d’utiliser Staff.' }); return; }
  next();
}

/** Jeton d'agent d'une session : `<id>.<hmac>`, recalculable par le hub (sel stocké en base). */
/** Durée de validité d'un jeton d'agent (renouvelé à chaque démarrage de la session). */
export const DUREE_JETON_MS = 14 * 86_400_000;

/**
 * Jeton d'agent d'une session : `<id>.<expiration en s>.<hmac>`, recalculable par le hub (sel en base).
 * Révocation : changer le sel (`nouveauSel`) invalide tout jeton émis — fait à chaque démarrage, pause, arrêt et archivage.
 */
export function jetonSession(s: Pick<SessionRow, 'id' | 'sel'>, expiration = Math.floor((Date.now() + DUREE_JETON_MS) / 1000)): string {
  const mac = crypto.createHmac('sha256', SESSION_SECRET).update(`eq:${s.id}:${s.sel}:${expiration}`).digest('base64url');
  return `${s.id}.${expiration}.${mac}`;
}

declare module 'express-serve-static-core' {
  interface Request { staffSession?: SessionRow }
}

/** Agent : `Authorization: Bearer <EQ_TOKEN>` (non expiré, sel courant). Pose req.staffSession. */
export async function requireAgent(req: Request, res: Response, next: NextFunction): Promise<void> {
  const m = /^Bearer\s+(\d+)\.(\d+)\.([\w-]+)$/.exec(req.headers.authorization || '');
  if (!m) { res.status(401).json({ error: 'err auth jeton absent' }); return; }
  const [, sid, exp] = m;
  if (Number(exp) * 1000 < Date.now()) { res.status(401).json({ error: 'err auth jeton expiré' }); return; }
  const s = await getSession(Number(sid));
  if (!s || s.archivee) { res.status(401).json({ error: 'err auth session inconnue' }); return; }
  const attendu = jetonSession(s, Number(exp));
  const recu = `${m[1]}.${m[2]}.${m[3]}`;
  if (attendu.length !== recu.length || !crypto.timingSafeEqual(Buffer.from(attendu), Buffer.from(recu))) {
    res.status(401).json({ error: 'err auth jeton invalide' }); return;
  }
  req.staffSession = s;
  next();
}

/** Jeton du relais d'une machine : fichier 0600 dans STAFF_HOME, créé au premier démarrage du hub. */
export function jetonRelais(machine: string): string {
  const f = path.join(STAFF_HOME, `relais-${machine}.token`);
  fs.mkdirSync(STAFF_HOME, { recursive: true, mode: 0o700 });
  if (!fs.existsSync(f)) fs.writeFileSync(f, crypto.randomBytes(32).toString('base64url'), { mode: 0o600 });
  return fs.readFileSync(f, 'utf8').trim();
}

export function verifierJetonRelais(machine: string, jeton: string): boolean {
  if (!/^[a-z0-9-]{1,40}$/.test(machine)) return false;
  const f = path.join(STAFF_HOME, `relais-${machine}.token`);
  if (!fs.existsSync(f)) return false;
  const a = Buffer.from(fs.readFileSync(f, 'utf8').trim());
  const b = Buffer.from(jeton);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Masque les motifs de secrets avant enregistrement d'un événement (§14.6). */
export function masquerSecrets(texte: string): string {
  return texte
    // Bearer d'abord : sinon « authorization: Bearer <jeton> » ne masquerait que le mot Bearer.
    .replace(/(Bearer\s+)[\w.~+/=-]{8,}/gi, '$1«masqué»')
    .replace(/((?:api[_-]?key|token|secret|password|passwd|mot_de_passe|authorization)["']?\s*[:=]\s*["']?)[^\s"',]{6,}/gi, '$1«masqué»')
    // Jetons de Staff : EQ_TOKEN, en-têtes d'exploitation et du tunnel (quel que soit le séparateur).
    .replace(/((?:EQ_TOKEN|x-staff-ops|x-staff-tunnel|x-staff-jeton)["']?\s*[:=]\s*["']?)[^\s"',]{4,}/gi, '$1«masqué»')
    .replace(/\b(sk-[A-Za-z0-9_-]{16,}|gh[pousr]_[A-Za-z0-9]{20,}|xox[abposr]-[A-Za-z0-9-]{10,}|AKIA[0-9A-Z]{16})\b/g, '«masqué»')
    .replace(/(postgres(?:ql)?:\/\/[^:\s]+:)[^@\s]+@/g, '$1«masqué»@');
}
