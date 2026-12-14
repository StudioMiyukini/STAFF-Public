/*
 * @id     cmscore.lib_totp
 * @do     verifier_totp
 * @role   securite
 * @layer  outil
 * @human  Authentification à deux facteurs (TOTP, RFC 6238) sans dépendance : génère un secret, l'URI otpauth pour les apps type Google Authenticator, et vérifie un code à 6 chiffres.
 */
import crypto from 'node:crypto';

const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** Encode des octets en base32 (RFC 4648, sans padding) — format attendu par les apps TOTP. */
function base32Encode(buf: Buffer): string {
  let bits = 0, value = 0, out = '';
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}

/** Décode une chaîne base32 en octets. */
function base32Decode(str: string): Buffer {
  const clean = str.toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0, value = 0; const out: number[] = [];
  for (const c of clean) {
    value = (value << 5) | B32.indexOf(c); bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 0xff); bits -= 8; }
  }
  return Buffer.from(out);
}

/** Génère un secret TOTP aléatoire (base32, 20 octets d'entropie). */
export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

/** URI otpauth:// à encoder en QR ou saisir manuellement dans l'app d'authentification. */
export function otpauthUri(secret: string, account: string, issuer: string): string {
  const lbl = encodeURIComponent(`${issuer}:${account}`);
  const q = new URLSearchParams({ secret, issuer, algorithm: 'SHA1', digits: '6', period: '30' });
  return `otpauth://totp/${lbl}?${q.toString()}`;
}

/** Calcule le code TOTP à 6 chiffres pour un pas de temps donné. */
function codeForCounter(secret: string, counter: number): string {
  const key = base32Decode(secret);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const bin = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  return (bin % 1_000_000).toString().padStart(6, '0');
}

/** Vérifie un code TOTP (fenêtre ±1 pas de 30 s pour tolérer la dérive d'horloge). */
export function verifyTotp(token: string, secret: string, window = 1): boolean {
  const t = (token || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(t) || !secret) return false;
  const counter = Math.floor(Date.now() / 1000 / 30);
  for (let i = -window; i <= window; i++) {
    // Comparaison à temps constant pour éviter les attaques temporelles.
    const expected = codeForCounter(secret, counter + i);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(t))) return true;
  }
  return false;
}

/**
 * Comme verifyTotp, mais renvoie le PAS de temps reconnu (compteur RFC 6238), ou null.
 * Sert à l'anti-rejeu : un code n'est accepté qu'une fois par compte (pas > dernier pas accepté).
 */
export function pasTotp(token: string, secret: string, window = 1, maintenantMs = Date.now()): number | null {
  const t = (token || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(t) || !secret) return null;
  const counter = Math.floor(maintenantMs / 1000 / 30);
  for (let i = -window; i <= window; i++) {
    const expected = codeForCounter(secret, counter + i);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(t))) return counter + i;
  }
  return null;
}

/** Anti-rejeu (règle pure) : un pas est neuf s'il dépasse strictement le dernier pas accepté du compte. */
export function pasNeuf(pas: number | null, dernierAccepte: number | null | undefined): boolean {
  return pas !== null && pas > Number(dernierAccepte || 0);
}

/** Code à 6 chiffres d'un pas donné (tests, outils). */
export function codeTotpPourPas(secret: string, pas: number): string { return codeForCounter(secret, pas); }

/** Génère des codes de secours (à usage unique) à stocker hachés. */
export function generateBackupCodes(n = 8): string[] {
  return Array.from({ length: n }, () =>
    crypto.randomBytes(5).toString('hex').replace(/(.{5})(.{5})/, '$1-$2'),
  );
}
