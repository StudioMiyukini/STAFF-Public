/*
 * @id     cmscore.lib_audit.tests
 * @do     tester_audit
 * @role   test
 * @layer  test
 * @human  Tests unitaires du module « audit ».
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { describe as decrire } from './audit.ts';

// Le journal d'audit répond à « qui a touché quoi ». Ces tests verrouillent la
// seconde moitié de la question : l'objet touché doit rester reconnaissable,
// y compris quand la route est imbriquée.

test('audit : une route plate garde son nom d’entité', () => {
  assert.deepEqual(decrire('/api/admin/pages'), { entity: 'pages', entityId: '' });
  assert.deepEqual(decrire('/api/admin/media'), { entity: 'media', entityId: '' });
});

test('audit : l’identifiant est le premier nombre rencontré', () => {
  assert.deepEqual(decrire('/api/admin/pages/12/edit'), { entity: 'pages', entityId: '12' });
  assert.deepEqual(decrire('/api/admin/orders/7'), { entity: 'orders', entityId: '7' });
});

test('audit : une route imbriquée garde le type d’objet', () => {
  // Avant, tout ceci se journalisait sous « forum » : on savait qu'un objet du
  // forum avait bougé, pas lequel.
  assert.deepEqual(decrire('/api/admin/forum/categories/3'), { entity: 'forum/categories', entityId: '3' });
  assert.deepEqual(decrire('/api/admin/forum/topics'), { entity: 'forum/topics', entityId: '' });
  assert.deepEqual(decrire('/api/admin/newsletter/campaigns'), { entity: 'newsletter/campaigns', entityId: '' });
});

test('audit : l’entité s’arrête au premier nombre', () => {
  // « 12 » nomme un objet, il n'entre pas dans le type.
  assert.equal(decrire('/api/admin/forms/12/results').entity, 'forms');
  assert.equal(decrire('/api/admin/forms/12/results').entityId, '12');
});

test('audit : l’entité ne dépasse jamais deux segments', () => {
  assert.equal(decrire('/api/admin/a/b/c/d').entity, 'a/b');
});

test('audit : une route publique est décrite comme les autres', () => {
  assert.deepEqual(decrire('/api/public/pages'), { entity: 'public/pages', entityId: '' });
});

test('audit : un chemin vide ne fait pas tomber le journal', () => {
  assert.deepEqual(decrire('/api/admin/'), { entity: '', entityId: '' });
  assert.deepEqual(decrire(''), { entity: '', entityId: '' });
});
