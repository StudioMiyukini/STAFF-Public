/*
 * @id     cmscore.lib_password.tests
 * @do     tester_password
 * @role   test
 * @layer  test
 * @human  Tests unitaires du module « password ».
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { hashPassword, verifyPassword, checkCredentials, loginCheck, needsRehash, passwordIssue, PASSWORD_MIN } from './password.ts';

test('hashPassword utilise 12 tours bcrypt', () => {
  assert.equal(bcrypt.getRounds(hashPassword('abc12345')), 12);
});

test('verifyPassword reste compatible avec un hash hérité à 10 tours', () => {
  const legacy = bcrypt.hashSync('abc12345', 10);
  assert.equal(verifyPassword('abc12345', legacy), true);
  assert.equal(needsRehash(legacy), true);
  assert.equal(needsRehash(hashPassword('abc12345')), false);
});

test('checkCredentials : vrai seulement avec le bon mot de passe', () => {
  const h = hashPassword('abc12345');
  assert.equal(checkCredentials('abc12345', h), true);
  assert.equal(checkCredentials('mauvais1', h), false);
  assert.equal(checkCredentials('abc12345', undefined), false);
  assert.equal(checkCredentials('abc12345', ''), false);
});

test('checkCredentials exécute bcrypt même sans compte (pas d\'énumération par le temps)', () => {
  const h = hashPassword('abc12345');
  checkCredentials('x', undefined); // amorce le hash factice
  const t = (fn: () => void) => { const s = performance.now(); for (let i = 0; i < 3; i++) fn(); return performance.now() - s; };
  const absent = t(() => checkCredentials('abc12345', undefined));
  const present = t(() => checkCredentials('mauvais1', h));
  // Les deux chemins coûtent un bcrypt complet : même ordre de grandeur.
  assert.ok(absent > present * 0.5, `absent=${absent.toFixed(0)}ms présent=${present.toFixed(0)}ms`);
});

test('politique unique : PASSWORD_MIN vaut 10', () => {
  assert.equal(PASSWORD_MIN, 10);
  assert.notEqual(passwordIssue('abcde1234'), null); // 9 caractères
  assert.equal(passwordIssue('abcde12345'), null);
});

test('loginCheck : demande la remise à niveau d\'un hash hérité', () => {
  const legacy = bcrypt.hashSync('abc12345', 10);
  assert.deepEqual(loginCheck('abc12345', legacy), { ok: true, upgrade: true });
  assert.deepEqual(loginCheck('abc12345', hashPassword('abc12345')), { ok: true, upgrade: false });
  assert.deepEqual(loginCheck('mauvais1', legacy), { ok: false, upgrade: false });
  assert.deepEqual(loginCheck('abc12345', undefined), { ok: false, upgrade: false });
});
