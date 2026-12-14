/*
 * @id     cmscore.lib_security
 * @do     definir_types_security_config
 * @role   securite
 * @layer  infra
 * @human  lib serveur — module « security ».
 */
import type { Request, Response, NextFunction, RequestHandler } from 'express';

// En-têtes de sécurité HTTP. Centralisés ici ; CSP et HSTS sont configurables
// depuis l'admin (page Performance & sécurité) car ils peuvent, mal réglés, casser le site.

export interface SecurityConfig {
  cspEnabled: boolean;
  hstsEnabled: boolean;
  frameDeny: boolean;
  isProd: boolean;
}

/**
 * Content-Security-Policy adaptée au site :
 * - scripts servis localement (bundle Vite, aucun inline) → 'self'
 * - styles inline + variables de thème + Google Fonts → 'unsafe-inline' + fonts.googleapis
 * - images : locales, data: (base64), et toute source https (galeries, logos externes)
 * - iframes : YouTube nocookie (bloc vidéo) uniquement
 * Le paiement Stripe se fait par redirection complète (pas de Stripe.js), rien à autoriser ici.
 */
export function buildCsp(frameDeny: boolean): string {
  return [
    `default-src 'self'`,
    `base-uri 'self'`,
    `object-src 'none'`,
    `frame-ancestors ${frameDeny ? `'none'` : `'self'`}`,
    `img-src 'self' data: blob: https:`,
    `font-src 'self' data: https://fonts.gstatic.com`,
    `style-src 'self' 'unsafe-inline' https://fonts.googleapis.com`,
    `script-src 'self'`,
    `connect-src 'self'`,
    `frame-src 'self' https://www.youtube-nocookie.com https://www.youtube.com`,
    `media-src 'self' https: data:`,
    `form-action 'self'`,
  ].join('; ');
}

/** Middleware d'en-têtes de sécurité. `getConfig` est relu à chaque requête (bascule à chaud). */
export function securityHeaders(getConfig: () => SecurityConfig): RequestHandler {
  return (_req: Request, res: Response, next: NextFunction): void => {
    const cfg = getConfig();
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', cfg.frameDeny ? 'DENY' : 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('X-DNS-Prefetch-Control', 'off');
    res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=(), interest-cohort=()');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
    if (cfg.cspEnabled) res.setHeader('Content-Security-Policy', buildCsp(cfg.frameDeny));
    // CSP désactivée : on garde au moins l'interdiction d'être encadré (frame-ancestors, plus fiable que X-Frame-Options).
    else if (cfg.frameDeny) res.setHeader('Content-Security-Policy', "frame-ancestors 'none'");
    // HSTS : uniquement en prod (HTTPS via le tunnel Cloudflare) pour ne pas piéger le dev en http.
    if (cfg.hstsEnabled && cfg.isProd) res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
    next();
  };
}

const UNSAFE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Vrai si la requête d'écriture vient d'une autre origine que le site.
 * 1. Sec-Fetch-Site (navigateurs récents) : seuls « same-origin » et « none »
 *    (navigation saisie par l'utilisateur) passent. « same-site » est refusé :
 *    un sous-domaine voisin reçoit le cookie SameSite=Lax et pourrait écrire.
 * 2. Sinon, l'en-tête Origin doit désigner l'hôte servi.
 * 3. Ni l'un ni l'autre (curl, scripts, vieux clients) : laissé passer — ces
 *    clients n'envoient pas le cookie d'un visiteur à son insu.
 */
export function isCrossOriginWrite(method: string, headers: Record<string, string | string[] | undefined>): boolean {
  if (!UNSAFE_METHODS.has(method.toUpperCase())) return false;
  const h = (k: string) => { const v = headers[k]; return Array.isArray(v) ? v[0] : v; };
  const site = h('sec-fetch-site');
  if (site) return site !== 'same-origin' && site !== 'none';
  const origin = h('origin');
  if (!origin) return false;
  if (origin === 'null') return true;
  const host = h('x-forwarded-host') || h('host');
  try { return new URL(origin).host !== host; } catch { return true; }
}

/** Garde CSRF en défense en profondeur, en plus du cookie SameSite=Lax. */
export function csrfGuard(req: Request, res: Response, next: NextFunction): void {
  if (isCrossOriginWrite(req.method, req.headers)) {
    res.status(403).json({ error: 'Requête inter-origine refusée' });
    return;
  }
  next();
}
