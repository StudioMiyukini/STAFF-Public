/*
 * @id     cmscore.lib_totp.tests
 * @do     tester_totp
 * @role   test
 * @layer  test
 * @human  Tests unitaires du module « totp ».
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateTotpSecret, pasTotp, pasNeuf, codeTotpPourPas, verifyTotp } from './totp.ts';

test('pasTotp : reconnaît le pas courant et ±1, refuse au-delà', () => {
  const s = generateTotpSecret();
  const t = 1_800_000_000_000;
  const pas = Math.floor(t / 30_000);
  assert.equal(pasTotp(codeTotpPourPas(s, pas), s, 1, t), pas);
  assert.equal(pasTotp(codeTotpPourPas(s, pas - 1), s, 1, t), pas - 1);
  assert.equal(pasTotp(codeTotpPourPas(s, pas + 1), s, 1, t), pas + 1);
  assert.equal(pasTotp(codeTotpPourPas(s, pas - 3), s, 1, t), null);
  assert.equal(pasTotp('12a456', s, 1, t), null);
  assert.equal(pasTotp('123456', '', 1, t), null);
});

test('pasNeuf : un code ne sert qu’une fois (anti-rejeu)', () => {
  assert.equal(pasNeuf(100, 0), true);
  assert.equal(pasNeuf(100, null), true);
  assert.equal(pasNeuf(100, 99), true);
  assert.equal(pasNeuf(100, 100), false, 'même pas : rejeu refusé');
  assert.equal(pasNeuf(99, 100), false, 'pas plus ancien (fenêtre −1) après un plus récent : refusé');
  assert.equal(pasNeuf(null, 0), false);
});

test('verifyTotp reste compatible', () => {
  const s = generateTotpSecret();
  assert.equal(verifyTotp(codeTotpPourPas(s, Math.floor(Date.now() / 30_000)), s), true);
});
