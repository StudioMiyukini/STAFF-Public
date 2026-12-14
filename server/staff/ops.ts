/*
 * @id     staff.ops
 * @do     authentifier_exploitation_locale
 * @role   securite
 * @layer  infra
 * @human  Staff : accès d'exploitation LOCAL sans connexion — boucle locale uniquement (jamais via le tunnel : refus si CF-Connecting-IP ou X-Forwarded-For), jeton en en-tête lu dans /opt/staff/.secrets/staff-ops.token (0600).
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Request, Response, NextFunction } from 'express';

export const FICHIER_JETON_OPS = process.env.STAFF_OPS_TOKEN_FILE || '/opt/staff/.secrets/staff-ops.token';
export const ENTETE_OPS = 'x-staff-ops';

/** Crée le jeton au démarrage s'il manque (0600). */
export function assurerJetonOps(): void {
  if (fs.existsSync(FICHIER_JETON_OPS)) return;
  fs.mkdirSync(path.dirname(FICHIER_JETON_OPS), { recursive: true, mode: 0o700 });
  fs.writeFileSync(FICHIER_JETON_OPS, crypto.randomBytes(32).toString('base64url') + '\n', { mode: 0o600 });
}

/** Requête venue de la machine elle-même, sans passer par un proxy (cloudflared ajoute toujours ces en-têtes). */
export function estBoucleLocaleDirecte(remote: string | undefined, entetes: Record<string, unknown>): boolean {
  const r = (remote || '').replace(/^::ffff:/, '');
  if (r !== '127.0.0.1' && r !== '::1') return false;
  return !entetes['cf-connecting-ip'] && !entetes['x-forwarded-for'] && !entetes['cf-ray'] && !entetes['forwarded'];
}

let jetonCache: { valeur: string; t: number } | null = null;
function jeton(): string | null {
  if (jetonCache && Date.now() - jetonCache.t < 60_000) return jetonCache.valeur;
  try { jetonCache = { valeur: fs.readFileSync(FICHIER_JETON_OPS, 'utf8').trim(), t: Date.now() }; return jetonCache.valeur; } catch { return null; }
}

/** Vrai si la requête porte un jeton d'exploitation valide ET vient directement de la boucle locale. */
export function estOpsLocal(req: Request): boolean {
  const recu = req.headers[ENTETE_OPS];
  if (typeof recu !== 'string' || !recu) return false;
  if (!estBoucleLocaleDirecte(req.socket.remoteAddress, req.headers as Record<string, unknown>)) return false;
  const attendu = jeton();
  if (!attendu || attendu.length !== recu.length) return false;
  return crypto.timingSafeEqual(Buffer.from(attendu), Buffer.from(recu));
}

declare module 'express-serve-static-core' {
  interface Request { tunnelVerifie?: boolean }
}

/**
 * Premier middleware du hub (audit M2) : ne croire CF-Connecting-IP / X-Forwarded-For que si la requête porte l'en-tête
 * secret X-Staff-Tunnel posé par Cloudflare (règle de transformation de la zone ; secret STAFF_TUNNEL_SECRET dans .env.local).
 * Sinon : ces en-têtes sont supprimés (req.ip = adresse du socket) et la requête est marquée « non locale » (cf-ray),
 * pour qu'un en-tête de proxy falsifié ne donne jamais l'accès réservé à la boucle locale directe.
 */
export function verifierTunnel(req: Request, _res: Response, next: NextFunction): void {
  const secret = process.env.STAFF_TUNNEL_SECRET || '';
  const recu = req.headers['x-staff-tunnel'];
  delete req.headers['x-staff-tunnel'];
  const ok = !!secret && typeof recu === 'string' && recu.length === secret.length && crypto.timingSafeEqual(Buffer.from(recu), Buffer.from(secret));
  req.tunnelVerifie = ok;
  if (!ok && (req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.headers['cf-ray'] || req.headers['forwarded'])) {
    delete req.headers['cf-connecting-ip'];
    delete req.headers['x-forwarded-for'];
    delete req.headers['forwarded'];
    req.headers['cf-ray'] = String(req.headers['cf-ray'] || 'non-verifie');
  }
  next();
}
