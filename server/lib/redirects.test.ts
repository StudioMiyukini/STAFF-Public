/*
 * @id     cmscore.lib_redirects.tests
 * @do     tester_redirects
 * @role   test
 * @layer  test
 * @human  Tests unitaires du module « redirects ».
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizePath } from './redirects';

// La normalisation decide si une redirection s'applique : /Ancienne-Page/ et
// /ancienne-page doivent viser la meme regle, sinon la migration d'un site laisse
// des 404 selon la casse ou le slash final de l'URL saisie.

test('met en minuscules', () => {
  assert.equal(normalizePath('/Ancienne-Page'), '/ancienne-page');
});

test('retire le slash final, sauf a la racine', () => {
  assert.equal(normalizePath('/blog/'), '/blog');
  assert.equal(normalizePath('/blog///'), '/blog');
  assert.equal(normalizePath('/'), '/');
});

test('retire la chaine de requete et l ancre', () => {
  assert.equal(normalizePath('/page?utm_source=x'), '/page');
  assert.equal(normalizePath('/page#section'), '/page');
  assert.equal(normalizePath('/page?a=1#b'), '/page');
});

test('ajoute le slash initial manquant', () => {
  assert.equal(normalizePath('page'), '/page');
});

test('les entrees vides retombent sur la racine', () => {
  assert.equal(normalizePath(''), '/');
  assert.equal(normalizePath('   '), '/');
});

test('la normalisation est idempotente', () => {
  for (const p of ['/A/', 'b', '/c?d=1', '', '/']) {
    assert.equal(normalizePath(normalizePath(p)), normalizePath(p), p);
  }
});
