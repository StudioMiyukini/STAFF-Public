/*
 * @id     staff.trames.test
 * @do     tester_validation_trames
 * @role   test
 * @layer  domaine
 * @human  Tests : validation des événements du relais (types connus, usage borné).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validerEvenementRelais } from './trames';

test('trames : type connu exigé, identifiant entier positif', () => {
  assert.ok('ev' in validerEvenementRelais(3, { type: 'texte', texte: 'x' }));
  assert.ok('refus' in validerEvenementRelais(3, { type: 'piratage' }));
  assert.ok('refus' in validerEvenementRelais('abc', { type: 'texte' }));
  assert.ok('refus' in validerEvenementRelais(-1, { type: 'texte' }));
  assert.ok('refus' in validerEvenementRelais(3, null));
});

test('trames : usage ni négatif ni absurde, nettoyé', () => {
  const r = validerEvenementRelais(3, { type: 'usage', usage: { input_tokens: 10, output_tokens: 5, extra: 'x' }, cout_usd: 0.1 }) as any;
  assert.deepEqual(r.ev, { type: 'usage', usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }, cout_usd: 0.1 });
  assert.ok('refus' in validerEvenementRelais(3, { type: 'usage', usage: { input_tokens: -5 } }));
  assert.ok('refus' in validerEvenementRelais(3, { type: 'usage', usage: { output_tokens: 1e12 } }));
  assert.ok('refus' in validerEvenementRelais(3, { type: 'usage', usage: { output_tokens: 'NaN' } }));
  assert.ok('refus' in validerEvenementRelais(3, { type: 'usage', usage: {}, cout_usd: -1 }));
  assert.ok('refus' in validerEvenementRelais(3, { type: 'contexte', tokens: -1 }));
});
