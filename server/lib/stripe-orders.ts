/*
 * @id     cmscore.lib_stripe_orders
 * @do     finaliser_commande_stripe
 * @role   metier
 * @layer  domaine
 * @human  Crée la commande d'un checkout Stripe payé — une seule fois, que l'appel vienne du retour du visiteur ou du webhook.
 */
import type { Request } from 'express';
import type { SessionData } from 'express-session';
import type Stripe from 'stripe';
import { pool } from '../db/client';
import { getCartDetails } from './cart';
import { getOrCreateCustomerByEmail } from './customers';
import { createOrderFromCart, findOrderByStripeSession } from './orders';
import { sendTransactionalEmail, buildOrderEmailHtml, readEmailSettings } from './email';

export type PendingCheckout = NonNullable<SessionData['pendingStripeCheckout']>;

/** Copie serveur du checkout ouvert (le webhook n'a pas accès à la session du visiteur). */
export async function savePendingCheckout(sessionId: string, pending: PendingCheckout): Promise<void> {
  await pool.query(
    `INSERT INTO stripe_pending (session_id, payload) VALUES ($1, $2)
     ON CONFLICT (session_id) DO UPDATE SET payload = EXCLUDED.payload`,
    [sessionId, JSON.stringify(pending)],
  );
  // Ménage : un checkout jamais payé n'a plus d'intérêt après 30 jours.
  await pool.query(`DELETE FROM stripe_pending WHERE created_at < ((now() - interval '30 days') AT TIME ZONE 'utc')::text`);
}

export async function loadPendingCheckout(sessionId: string): Promise<PendingCheckout | null> {
  const { rows } = await pool.query<{ payload: string }>('SELECT payload FROM stripe_pending WHERE session_id = $1', [sessionId]);
  return rows[0] ? (JSON.parse(rows[0].payload) as PendingCheckout) : null;
}

type Order = NonNullable<Awaited<ReturnType<typeof findOrderByStripeSession>>>;
type Customer = Awaited<ReturnType<typeof getOrCreateCustomerByEmail>>['customer'];

export type CompletionResult =
  | { status: 'existing'; order: Order }
  | { status: 'created'; order: Order; customer: Customer; createdCustomer: boolean }
  | { status: 'unpaid' }
  | { status: 'mismatch'; error: string };

/** Panier recalculé à partir du checkout mémorisé, sans requête HTTP réelle. */
function cartRequest(pending: PendingCheckout): Request {
  return { session: { cart: pending.cart || [], couponCode: pending.couponCode || '', shippingMethodId: pending.shippingMethodId || 0 } } as unknown as Request;
}

// Drizzle emballe l'erreur pg : le code SQLSTATE est sur l'erreur ou sur sa cause.
export const isUniqueViolation = (err: unknown) => {
  const e = err as { code?: string; cause?: { code?: string } } | null;
  return e?.code === '23505' || e?.cause?.code === '23505';
};

/** Deux finalisations simultanées créeraient le même client : la seconde relit celui de la première. */
async function customerFor(pending: PendingCheckout) {
  const info = { name: pending.customer_name, email: pending.customer_email, phone: pending.customer_phone, company: pending.customer_company, address: pending.shipping_address };
  try { return await getOrCreateCustomerByEmail(info); }
  catch (err) { if (isUniqueViolation(err)) return getOrCreateCustomerByEmail(info); throw err; }
}

/**
 * Crée la commande d'une session Stripe payée. Idempotent : une commande déjà créée
 * pour cette session est renvoyée telle quelle (index unique en base pour le cas
 * concurrent retour visiteur / webhook).
 */
export async function completeStripeCheckout(sessionId: string, pending: PendingCheckout, stripeSession: Stripe.Checkout.Session): Promise<CompletionResult> {
  const existing = await findOrderByStripeSession(sessionId);
  if (existing) return { status: 'existing', order: existing };
  if (stripeSession.payment_status !== 'paid') return { status: 'unpaid' };
  if (stripeSession.amount_total !== pending.expectedTotalCents || (stripeSession.currency || 'eur') !== 'eur') {
    return { status: 'mismatch', error: 'Montant payé différent du montant de la commande' };
  }
  // Prix, stock ou coupon modifiés entre le paiement et la finalisation : on ne crée
  // pas une commande dont le contenu ne correspond plus à ce qui a été payé.
  const cart = await getCartDetails(cartRequest(pending));
  if (cart.totalCents !== pending.expectedTotalCents) {
    return { status: 'mismatch', error: 'Le panier a changé depuis le paiement — contacte-nous avec ta référence Stripe.' };
  }
  const { customer, created } = await customerFor(pending);
  let result: Awaited<ReturnType<typeof createOrderFromCart>>;
  try {
    result = await createOrderFromCart(cart, {
      customer_id: customer?.id ?? null,
      customer_name: pending.customer_name,
      customer_email: pending.customer_email,
      customer_phone: pending.customer_phone,
      customer_company: pending.customer_company,
      shipping_address: pending.shipping_address,
      notes: pending.notes,
    }, { status: 'processing', payment_provider: 'stripe', payment_status: 'paid', stripe_session_id: sessionId });
  } catch (err) {
    // L'autre chemin (webhook ou retour visiteur) a créé la commande entre-temps.
    if (isUniqueViolation(err)) {
      const order = await findOrderByStripeSession(sessionId);
      if (order) return { status: 'existing', order };
    }
    throw err;
  }
  const { order, items } = result;
  await pool.query('DELETE FROM stripe_pending WHERE session_id = $1', [sessionId]);

  const emailCfg = readEmailSettings();
  await sendTransactionalEmail({ to: order.customer_email, subject: `Confirmation commande ${order.order_number}`, html: buildOrderEmailHtml(order, items), eventType: 'stripe_customer_confirmation' });
  if (emailCfg.notifyOnOrder && emailCfg.notifyTo) await sendTransactionalEmail({ to: emailCfg.notifyTo, subject: `Nouvelle commande Stripe ${order.order_number}`, html: buildOrderEmailHtml(order, items), eventType: 'stripe_admin_notification' });
  return { status: 'created', order, customer, createdCustomer: created };
}

/** Événements Stripe qui signalent un checkout réglé. */
export const PAID_EVENTS = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded']);
