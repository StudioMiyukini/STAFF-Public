/*
 * @id     cmscore.lib_stripe_lines.tests
 * @do     tester_stripe_lines
 * @role   test
 * @layer  test
 * @human  Tests unitaires du module « stripe-lines ».
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripeLineItems, type StripeCartView } from './stripe-lines.ts';

const sum = (lines: ReturnType<typeof stripeLineItems>) => lines.reduce((s, l) => s + l.quantity * l.price_data.unit_amount, 0);
const item = (name: string, unit: number, qty: number) => ({ quantity: qty, unitPriceCents: unit, product: { name }, variantLabel: '' });

test('sans remise : articles + port + taxe, somme = total', () => {
  const cart: StripeCartView = { items: [item('A', 1000, 2), item('B', 550, 1)], subtotalCents: 2550, discountCents: 0, shippingCents: 490, taxCents: 608, totalCents: 3648 };
  const lines = stripeLineItems(cart);
  assert.equal(lines.length, 4);
  assert.equal(sum(lines), cart.totalCents);
});

test('avec remise : une ligne unique au total exact', () => {
  const cart: StripeCartView = { items: [item('A', 1000, 2)], subtotalCents: 2000, discountCents: 500, shippingCents: 0, taxCents: 300, totalCents: 1800 };
  const lines = stripeLineItems(cart);
  assert.equal(lines.length, 1);
  assert.equal(sum(lines), 1800);
});

test('total nul ou négatif refusé', () => {
  assert.throws(() => stripeLineItems({ items: [item('A', 0, 1)], subtotalCents: 0, discountCents: 0, shippingCents: 0, taxCents: 0, totalCents: 0 }));
});
