/*
 * @id     cmscore.lib_stripe_lines
 * @do     construire_lignes_stripe
 * @role   metier
 * @layer  outil
 * @human  Traduit un panier en lignes Stripe Checkout dont la somme vaut exactement le total de la commande (port, taxe et remise compris).
 */

export interface StripeCartView {
  items: Array<{ quantity: number; unitPriceCents: number; product: { name: string }; variantLabel: string }>;
  subtotalCents: number;
  discountCents: number;
  shippingCents: number;
  taxCents: number;
  totalCents: number;
}

export interface StripeLine {
  quantity: number;
  price_data: { currency: 'eur'; unit_amount: number; product_data: { name: string } };
}

const line = (name: string, unit: number, quantity = 1): StripeLine =>
  ({ quantity, price_data: { currency: 'eur', unit_amount: unit, product_data: { name } } });

/**
 * Stripe n'accepte pas de ligne négative : avec une remise, ou si le détail ne
 * retombe pas pile sur le total, on facture une ligne unique au montant exact.
 * Sinon : une ligne par article, plus le port et la taxe s'il y en a.
 */
export function stripeLineItems(cart: StripeCartView): StripeLine[] {
  if (!(cart.totalCents > 0)) throw new Error('Montant de commande invalide');
  const detail = cart.items.map((i) => line(`${i.product.name}${i.variantLabel ? ` — ${i.variantLabel}` : ''}`, i.unitPriceCents, i.quantity));
  if (cart.shippingCents > 0) detail.push(line('Livraison', cart.shippingCents));
  if (cart.taxCents > 0) detail.push(line('Taxes', cart.taxCents));
  const sum = detail.reduce((s, l) => s + l.quantity * l.price_data.unit_amount, 0);
  if (cart.discountCents > 0 || sum !== cart.totalCents) {
    const n = cart.items.reduce((s, i) => s + i.quantity, 0);
    return [line(`Commande (${n} article${n > 1 ? 's' : ''}${cart.discountCents > 0 ? ', remise incluse' : ''})`, cart.totalCents)];
  }
  return detail;
}
