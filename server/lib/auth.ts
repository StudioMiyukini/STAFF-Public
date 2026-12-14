/*
 * @id     cmscore.lib_auth
 * @do     is_authed
 * @role   securite
 * @layer  infra
 * @human  lib serveur — module « auth ».
 */
import type { Request, Response, NextFunction } from 'express';
import type { AdminSession, CustomerSession } from '../../shared/types';

declare module 'express-session' {
  interface SessionData {
    admin?: AdminSession;
    pending2fa?: number;            // id admin en attente de code TOTP (2FA)
    pending2faAt?: number;          // horodatage (ms) de l'attente 2FA, pour l'expiration
    pendingTotpSetup?: string;     // secret TOTP en cours d'enrolement (pas encore activé)
    customer?: CustomerSession | null;
    siteUnlocked?: boolean; // visiteur ayant saisi le mot de passe du site privé
    cart?: Array<{ productId: number; quantity: number; variantKey: string }>;
    couponCode?: string;
    shippingMethodId?: number;
    pendingStripeCheckout?: {
      cart: Array<{ productId: number; quantity: number; variantKey: string }>;
      customer_name: string;
      customer_email: string;
      customer_phone: string;
      customer_company: string;
      shipping_address: string;
      notes: string;
      couponCode: string;
      shippingMethodId: number;
      expectedTotalCents: number;   // total facturé à Stripe, recontrôlé à la finalisation
    } | null;
    pendingStripeSessionId?: string;
  }
}

export function isAuthed(req: Request): boolean {
  return Boolean(req.session?.admin);
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!isAuthed(req)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  next();
}

export function isCustomerAuthed(req: Request): boolean {
  return Boolean(req.session?.customer);
}

export function requireCustomerAuth(req: Request, res: Response, next: NextFunction): void {
  if (!isCustomerAuthed(req)) {
    res.status(401).json({ error: 'Customer auth required' });
    return;
  }
  next();
}
