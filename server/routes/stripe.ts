/*
 * @id     cmscore.routes_stripe
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « stripe ».
 */
import { Router } from 'express';
import { z } from 'zod';
import Stripe from 'stripe';
import { STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, PUBLIC_BASE_URL } from '../env';
import { getCart, setCart, getCartDetails } from '../lib/cart';
import { rateLimit } from '../lib/rate-limit';
import { stripeLineItems } from '../lib/stripe-lines';
import { findOrderByStripeSession } from '../lib/orders';
import { savePendingCheckout, loadPendingCheckout, completeStripeCheckout, PAID_EVENTS } from '../lib/stripe-orders';

const router = Router();
const stripe = STRIPE_SECRET_KEY ? new Stripe(STRIPE_SECRET_KEY) : null;
const checkoutLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 10, message: 'Trop de tentatives. Réessaie dans quelques minutes.' });

const startSchema = z.object({
  customer_name: z.string().min(1),
  customer_email: z.string().email(),
  customer_phone: z.string().optional().default(''),
  customer_company: z.string().optional().default(''),
  shipping_address: z.string().optional().default(''),
  notes: z.string().optional().default(''),
});

router.post('/api/checkout/stripe', checkoutLimiter, async (req, res) => {
  if (!stripe) { res.status(503).json({ error: 'Stripe non configuré' }); return; }
  const parsed = startSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  const cart = await getCartDetails(req);
  if (!cart.items.length) { res.status(400).json({ error: 'Panier vide' }); return; }
  req.session.pendingStripeCheckout = {
    cart: getCart(req),
    ...parsed.data,
    couponCode: String(req.session.couponCode || ''),
    shippingMethodId: Number(req.session.shippingMethodId || 0),
    expectedTotalCents: cart.totalCents,
  };
  const successUrl = `${PUBLIC_BASE_URL.replace(/\/+$/, '')}/checkout/success?session_id={CHECKOUT_SESSION_ID}&stripe=1`;
  const cancelUrl = `${PUBLIC_BASE_URL.replace(/\/+$/, '')}/cart?stripe_cancel=1`;
  // Le montant facturé est le total de la commande (port, taxe, remise compris),
  // pas la seule somme des articles.
  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: stripeLineItems(cart),
    customer_email: parsed.data.customer_email,
    success_url: successUrl,
    cancel_url: cancelUrl,
  });
  req.session.pendingStripeSessionId = session.id;
  // Copie serveur : le webhook pourra créer la commande sans le navigateur du visiteur.
  await savePendingCheckout(session.id, req.session.pendingStripeCheckout!);
  res.json({ url: session.url, session_id: session.id });
});

router.post('/api/checkout/stripe/finalize', async (req, res) => {
  if (!stripe) { res.status(503).json({ error: 'Stripe non configuré' }); return; }
  const sessionId = String(req.session.pendingStripeSessionId || '');
  const claimed = String(req.body?.session_id || '');

  const clearPending = () => {
    setCart(req, []);
    req.session.couponCode = '';
    req.session.pendingStripeCheckout = null;
    req.session.pendingStripeSessionId = '';
  };

  // Idempotence : une commande existe déjà pour cette session Stripe (rechargement de
  // la page de succès) → on la renvoie sans recréer. Ne crée rien : sûr même avec
  // l'identifiant fourni par le client.
  const existing = await findOrderByStripeSession(sessionId || claimed);
  if (existing) {
    if (sessionId) clearPending();
    res.json({ ok: true, order_number: existing.order_number, total_cents: existing.total_cents });
    return;
  }

  // La session Stripe finalisée est celle que CE visiteur a ouverte, jamais un
  // identifiant fourni par le client : sinon un paiement modeste déjà réglé
  // servirait à valider un panier plus cher reconstitué ensuite.
  if (!sessionId) { res.status(400).json({ error: 'Pas de checkout Stripe en attente' }); return; }
  if (claimed && claimed !== sessionId) { res.status(409).json({ error: 'Session de paiement inattendue' }); return; }
  const pending = req.session.pendingStripeCheckout;
  if (!pending) { res.status(400).json({ error: 'Pas de checkout Stripe en attente' }); return; }
  const stripeSession = await stripe.checkout.sessions.retrieve(sessionId);
  const result = await completeStripeCheckout(sessionId, pending, stripeSession);
  if (result.status === 'unpaid') { res.status(402).json({ error: 'Paiement non confirmé' }); return; }
  if (result.status === 'mismatch') { res.status(409).json({ error: result.error, stripe_session_id: sessionId }); return; }
  // Sécurité : session seulement pour un compte fraîchement créé (invité) ou déjà authentifié.
  if (result.status === 'created') {
    const { customer, createdCustomer } = result;
    if (customer && (createdCustomer || req.session.customer?.id === customer.id)) {
      req.session.customer = { id: customer.id, name: customer.name, email: customer.email, phone: customer.phone, company: customer.company, address: customer.address };
    }
  }
  clearPending();
  res.json({ ok: true, order_number: result.order.order_number, total_cents: result.order.total_cents });
});

/**
 * Webhook Stripe : crée la commande d'un checkout payé même si le visiteur ne
 * revient jamais sur la page de succès. Le corps arrive brut (monté avant le parser
 * JSON dans index.ts) : la signature porte sur les octets exacts.
 * 2xx = traité ou ignoré ; 5xx = Stripe réessaiera.
 */
router.post('/api/stripe/webhook', async (req, res) => {
  if (!stripe || !STRIPE_WEBHOOK_SECRET) { res.status(503).json({ error: 'Webhook Stripe non configuré' }); return; }
  let event: Stripe.Event;
  try {
    event = stripe.webhooks.constructEvent(req.body as Buffer, String(req.headers['stripe-signature'] || ''), STRIPE_WEBHOOK_SECRET);
  } catch {
    res.status(400).json({ error: 'Signature invalide' });
    return;
  }
  if (!PAID_EVENTS.has(event.type)) { res.json({ received: true, ignored: event.type }); return; }
  const session = event.data.object as Stripe.Checkout.Session;
  const pending = await loadPendingCheckout(session.id);
  if (!pending) {
    // Déjà finalisée par le retour du visiteur (copie supprimée), ou checkout inconnu.
    const order = await findOrderByStripeSession(session.id);
    res.json({ received: true, order_number: order?.order_number ?? null });
    return;
  }
  const result = await completeStripeCheckout(session.id, pending, session);
  if (result.status === 'mismatch') console.warn(`[stripe] session ${session.id} : ${result.error}`);
  res.json({ received: true, status: result.status });
});

export default router;
