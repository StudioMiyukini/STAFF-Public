/*
 * @id     staff.garde_connexion
 * @do     proteger_connexion_sans_access
 * @role   securite
 * @layer  infra
 * @human  Staff sans Cloudflare Access : connexion par e-mail, limite par IP réelle et par compte, verrouillage progressif, journal des connexions, alerte nouvel appareil, changement de mot de passe imposé, fermeture des surfaces publiques du socle.
 */
import crypto from 'node:crypto';
import type { Request, Response, NextFunction } from 'express';
import { sqlRaw } from '../db/client';
import { COOKIE_SECURE } from '../env';
import { notifier } from './hub';
import { estOpsLocal } from './ops';
import { requireStaffSansMdp } from './auth';

export async function initGardeDb(): Promise<void> {
  await sqlRaw(`
    CREATE TABLE IF NOT EXISTS staff_connexions (
      id bigserial PRIMARY KEY, ts timestamptz NOT NULL DEFAULT now(), compte text NOT NULL, admin_id integer,
      ip text NOT NULL, ua text NOT NULL DEFAULT '', appareil text, etape text NOT NULL, resultat text NOT NULL);
    CREATE INDEX IF NOT EXISTS staff_connexions_ts ON staff_connexions(ts DESC);
    CREATE TABLE IF NOT EXISTS staff_verrous (
      cle text PRIMARY KEY, echecs integer NOT NULL DEFAULT 0, niveau integer NOT NULL DEFAULT 0,
      verrou_jusqua timestamptz, dernier_echec timestamptz);
    CREATE TABLE IF NOT EXISTS staff_appareils (
      id text NOT NULL, admin_id integer NOT NULL, ua text NOT NULL DEFAULT '', premiere_ip text NOT NULL DEFAULT '',
      cree_le timestamptz NOT NULL DEFAULT now(), vu_le timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (id, admin_id));
    CREATE TABLE IF NOT EXISTS staff_comptes (admin_id integer PRIMARY KEY, doit_changer_mdp boolean NOT NULL DEFAULT false);
  `);
}

// ───────────── Règles pures (testées) ─────────────

/** IP réelle : CF-Connecting-IP n'est crue que si la connexion vient de la boucle locale (cloudflared). */
export function ipReelle(remote: string | undefined, cfConnectingIp: string | undefined): string {
  const r = (remote || '').replace(/^::ffff:/, '');
  const loopback = r === '127.0.0.1' || r === '::1';
  if (loopback && cfConnectingIp && /^[0-9a-fA-F:.]{3,45}$/.test(cfConnectingIp.trim())) return cfConnectingIp.trim();
  return r || 'inconnue';
}

export const SEUIL_COMPTE = 5;   // échecs avant verrouillage d'un compte
export const SEUIL_IP = 8;       // échecs avant verrouillage d'une IP (le socle limite aussi à 10 essais / 15 min par IP)
/** Durées progressives de verrouillage (minutes) : 1, 5, 15, 60, puis 240. */
export function dureeVerrou(niveau: number): number {
  return [1, 5, 15, 60, 240][Math.min(Math.max(niveau, 1), 5) - 1];
}

// ───────────── Verrous ─────────────

async function verrouActif(cle: string): Promise<number> {
  const r = (await sqlRaw(`SELECT ceil(extract(epoch from (verrou_jusqua - now())) / 60)::int AS min FROM staff_verrous WHERE cle = $1 AND verrou_jusqua > now()`, [cle])).rows[0];
  return r ? Math.max(1, r.min) : 0;
}

/** Enregistre un échec ; renvoie la durée du verrou posé (minutes) ou 0. Les échecs vieux de plus d'1 h ne comptent plus. */
async function echec(cle: string, seuil: number): Promise<number> {
  const r = (await sqlRaw(`
    INSERT INTO staff_verrous (cle, echecs, dernier_echec) VALUES ($1, 1, now())
    ON CONFLICT (cle) DO UPDATE SET
      echecs = CASE WHEN staff_verrous.dernier_echec < now() - interval '1 hour' THEN 1 ELSE staff_verrous.echecs + 1 END,
      niveau = CASE WHEN staff_verrous.dernier_echec < now() - interval '24 hours' THEN 0 ELSE staff_verrous.niveau END,
      dernier_echec = now()
    RETURNING echecs, niveau`, [cle])).rows[0];
  if (r.echecs < seuil) return 0;
  const niveau = r.niveau + 1;
  const min = dureeVerrou(niveau);
  await sqlRaw(`UPDATE staff_verrous SET echecs = 0, niveau = $2, verrou_jusqua = now() + ($3 || ' minutes')::interval WHERE cle = $1`, [cle, niveau, String(min)]);
  return min;
}

async function reussite(cles: string[]): Promise<void> {
  await sqlRaw(`UPDATE staff_verrous SET echecs = 0, verrou_jusqua = NULL WHERE cle = ANY($1::text[])`, [cles]);
}

async function journal(c: { compte: string; admin_id: number | null; ip: string; ua: string; appareil: string | null; etape: string; resultat: string }): Promise<void> {
  await sqlRaw(`INSERT INTO staff_connexions (compte, admin_id, ip, ua, appareil, etape, resultat) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [c.compte.slice(0, 120), c.admin_id, c.ip, c.ua.slice(0, 300), c.appareil, c.etape, c.resultat]);
}

function lireCookie(req: Request, nom: string): string | null {
  const m = new RegExp(`(?:^|;\\s*)${nom}=([A-Za-z0-9_-]{20,64})`).exec(req.headers.cookie || '');
  return m ? m[1] : null;
}

/**
 * Garde de /api/auth/login et /api/auth/2fa/verify (monté AVANT les routes du socle).
 * - identifiant = e-mail du compte (insensible à la casse) ou nom d'utilisateur ;
 * - refus 429 si l'IP ou le compte est verrouillé ;
 * - à la réponse : journal, compteurs d'échecs, verrou progressif + notification, alerte nouvel appareil.
 */
export async function gardeConnexion(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (req.method !== 'POST') { next(); return; }
  // Monté sur un chemin : req.path est relatif (« / ») ; c'est baseUrl qui dit quelle route est appelée.
  const etape = (req.baseUrl + req.path).includes('/2fa/verify') ? 'totp' : 'mdp';
  // CF-Connecting-IP n'est cru que pour une requête dont le tunnel est vérifié (en-tête secret de Cloudflare).
  const ip = ipReelle(req.socket.remoteAddress, req.tunnelVerifie ? req.headers['cf-connecting-ip'] as string | undefined : undefined);
  const ua = String(req.headers['user-agent'] || '');
  let appareil = lireCookie(req, 'staff_appareil');
  if (!appareil) {
    appareil = crypto.randomBytes(24).toString('base64url');
    res.cookie('staff_appareil', appareil, { httpOnly: true, secure: COOKIE_SECURE, sameSite: 'lax', maxAge: 400 * 86_400_000, path: '/' });
  }
  let adminId: number | null = null;
  let compte = '';
  if (etape === 'mdp') {
    const saisi = String(req.body?.username ?? '').trim();
    const a = saisi ? (await sqlRaw(`SELECT id, username FROM admins WHERE (lower(email) = lower($1) AND email <> '') OR username = $1 ORDER BY (username = $1) DESC LIMIT 1`, [saisi])).rows[0] : undefined;
    if (a) { adminId = a.id; req.body.username = a.username; } // l'e-mail est traduit en identifiant pour la route du socle
    compte = saisi.toLowerCase();
  } else {
    adminId = req.session?.pending2fa ?? null;
    compte = adminId ? `#${adminId}` : '?';
  }
  // Verrou de compte par couple (audit M1) : appareil connu (cookie enregistré pour ce compte) ou, à défaut, IP.
  // Un tiers ne peut donc jamais verrouiller l’opérateur sur un appareil déjà connu.
  const appareilConnu = !!(adminId && appareil && (await sqlRaw('SELECT 1 FROM staff_appareils WHERE id = $1 AND admin_id = $2', [appareil, adminId])).rowCount);
  const cleCompte = `compte:${adminId ?? compte}@${appareilConnu ? 'app:' + appareil.slice(0, 12) : 'ip:' + ip}`;
  const cleIp = `ip:${ip}`;
  // Seul l'accès d'exploitation (jeton valide) échappe aux verrous ; la simple boucle locale y est soumise (agents sur le serveur).
  const locale = estOpsLocal(req);
  const bloque = locale ? 0 : Math.max(await verrouActif(cleIp), await verrouActif(cleCompte));
  if (bloque) {
    await journal({ compte, admin_id: adminId, ip, ua, appareil, etape, resultat: 'bloque' });
    res.status(429).json({ error: `Trop de tentatives. Réessaie dans ${bloque} min.` });
    return;
  }
  let reponse: any = null;
  const json = res.json.bind(res);
  res.json = (corps: any) => { reponse = corps; return json(corps); };
  res.on('finish', () => {
    void (async () => {
      if (res.statusCode === 200) {
        const complet = !(reponse && reponse.twoFactorRequired);
        await journal({ compte, admin_id: adminId, ip, ua, appareil, etape: complet ? 'session' : etape, resultat: 'ok' });
        if (!complet) return;
        await reussite([cleCompte, cleIp]);
        const connu = (await sqlRaw(`UPDATE staff_appareils SET vu_le = now() WHERE id = $1 AND admin_id = $2`, [appareil, adminId])).rowCount;
        if (!connu && adminId && !locale) {
          await sqlRaw(`INSERT INTO staff_appareils (id, admin_id, ua, premiere_ip) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING`, [appareil, adminId, ua.slice(0, 300), ip]);
          await notifier('securite', 'Connexion depuis un nouvel appareil', `IP ${ip} · ${ua.slice(0, 160)}\nSi ce n'est pas toi : change ton mot de passe et désactive puis réactive le TOTP.`);
        }
      } else if (res.statusCode === 401 || res.statusCode === 400) {
        await journal({ compte, admin_id: adminId, ip, ua, appareil, etape, resultat: 'echec' });
        if (locale) return;
        const mc = await echec(cleCompte, SEUIL_COMPTE);
        const mi = await echec(cleIp, SEUIL_IP);
        // Attaque répartie (beaucoup d'IP) : pas de verrou global, mais une alerte au-delà de 20 échecs en 1 h.
        const n = Number((await sqlRaw(`SELECT count(*)::int n FROM staff_connexions WHERE compte = $1 AND resultat = 'echec' AND ts > now() - interval '1 hour'`, [compte])).rows[0].n);
        if (adminId && n === 20) await notifier('securite', `20 échecs de connexion en 1 h sur ${compte}`, 'Attaque possible depuis plusieurs adresses. Le TOTP reste exigé ; envisage une règle Cloudflare (WAF / Turnstile) sur /api/auth.');
        if (mc || mi) {
          await notifier('securite', `Connexion verrouillée ${mc ? 'pour le compte ' + compte : 'pour l’IP ' + ip}`, `Trop d'échecs (${etape === 'totp' ? 'code TOTP' : 'mot de passe'}) depuis ${ip}. Verrou de ${Math.max(mc, mi)} min.`);
        }
      }
    })().catch((e) => console.error('[staff] garde connexion :', e.message));
  });
  next();
}

/** Changement de mot de passe imposé : levé quand /api/admin/account/password réussit. */
export function suivreChangementMdp(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'POST') {
    res.on('finish', () => {
      const id = req.session?.admin?.id;
      if (res.statusCode === 200 && id) void sqlRaw('UPDATE staff_comptes SET doit_changer_mdp = false WHERE admin_id = $1', [id]).catch(() => undefined);
    });
  }
  next();
}

export async function doitChangerMdp(adminId: number): Promise<boolean> {
  return !!(await sqlRaw('SELECT 1 FROM staff_comptes WHERE admin_id = $1 AND doit_changer_mdp', [adminId])).rowCount;
}

/** Sans Access, seules les surfaces utiles à Staff restent ouvertes sous /api (le reste du socle répond 404). */
export function surfacesApi(req: Request, res: Response, next: NextFunction): void {
  const p = req.path;
  if (/^\/(auth|staff|roles|health)(\/|$)/.test(p)) { next(); return; }
  // /api/admin du socle (export/import de base, mise à jour système, utilisateurs…) : fermé, sauf le changement de mot de passe.
  if (p === '/admin/account/password' && req.method === 'POST') { next(); return; }
  if (req.method === 'GET' && /^\/public\/(theme|features|settings|seo|menus)(\/|$)/.test(p)) { next(); return; }
  res.status(404).json({ error: 'Endpoint introuvable' });
}

/**
 * Modification du TOTP (M2) : /api/auth/2fa/setup|enable|disable. Si le compte a déjà un TOTP actif, la requête passe par
 * la garde Staff (connexion, inactivité, TOTP) — la route exige en plus mot de passe + code courant. Un premier enrôlement
 * (pas encore de TOTP) reste possible avec la seule connexion. Toute modification réussie (activation, remplacement,
 * désactivation) envoie une notification « TOTP modifié » (type securite, poussée).
 */
export async function gardeModifTotp(req: Request, res: Response, next: NextFunction): Promise<void> {
  if (req.method !== 'POST') { next(); return; }
  const id = req.session?.admin?.id;
  if (!id) { next(); return; } // la route répond 401 (requireAuth)
  const actif = (await sqlRaw('SELECT totp_enabled FROM admins WHERE id = $1', [id]).catch(() => ({ rows: [] as any[] }))).rows[0]?.totp_enabled === 1;
  if (/\/(enable|disable)$/.test(req.path)) {
    const geste = req.path.endsWith('disable') ? 'désactivé' : actif ? 'remplacé' : 'activé';
    res.on('finish', () => {
      if (res.statusCode !== 200) return;
      const ip = String(req.ip || '');
      void notifier('securite', `TOTP modifié (${geste})`, `Compte ${req.session?.admin?.username ?? id} · IP ${ip} · ${String(req.headers['user-agent'] || '').slice(0, 160)}\nSi ce n'est pas toi : change ton mot de passe tout de suite.`).catch(() => undefined);
    });
  }
  if (!actif) { next(); return; }
  try { await requireStaffSansMdp(req, res, next); } catch (e) { next(e); }
}
