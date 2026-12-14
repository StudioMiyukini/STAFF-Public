/*
 * @id     cmscore.lib_stripe_orders.tests
 * @do     tester_stripe_orders
 * @role   test
 * @layer  test
 * @human  Tests unitaires du module « stripe-orders ».
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isUniqueViolation } from './stripe-orders.ts';

test('isUniqueViolation reconnaît une erreur pg directe ou emballée par Drizzle', () => {
  assert.equal(isUniqueViolation({ code: '23505' }), true);
  assert.equal(isUniqueViolation({ message: 'Failed query', cause: { code: '23505' } }), true);
  assert.equal(isUniqueViolation({ cause: { code: '23503' } }), false);
  assert.equal(isUniqueViolation(null), false);
});
