/*
 * @id     cmscore.lib_visibility.tests
 * @do     tester_visibility
 * @role   test
 * @layer  test
 * @human  Tests unitaires du module « visibility ».
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { contentState, nowText } from './visibility';

// L'etat editorial decide de ce que voit le public. Ces tests verrouillent les
// combinaisons : une regression y publierait un brouillon ou un contenu programme.

const past = '2020-01-01 00:00:00';
const future = '2999-01-01 00:00:00';

test('un contenu publie sans programmation est en ligne', () => {
  assert.equal(contentState({ published: 1, publish_at: '', deleted_at: '' }), 'published');
});

test('un contenu non publie est un brouillon', () => {
  assert.equal(contentState({ published: 0, publish_at: '', deleted_at: '' }), 'draft');
});

test('un contenu publie avec une date future est programme', () => {
  assert.equal(contentState({ published: 1, publish_at: future, deleted_at: '' }), 'scheduled');
});

test('un contenu publie avec une date passee est en ligne', () => {
  assert.equal(contentState({ published: 1, publish_at: past, deleted_at: '' }), 'published');
});

test('la corbeille prime sur tout le reste', () => {
  assert.equal(contentState({ published: 1, publish_at: '', deleted_at: past }), 'trashed');
  assert.equal(contentState({ published: 1, publish_at: future, deleted_at: past }), 'trashed');
  assert.equal(contentState({ published: 0, publish_at: '', deleted_at: past }), 'trashed');
});

test('un brouillon programme reste un brouillon', () => {
  // published=0 l'emporte : programmer ne publie pas ce qui n'est pas destine a l'etre.
  assert.equal(contentState({ published: 0, publish_at: future, deleted_at: '' }), 'draft');
});

test('nowText produit le format texte des colonnes du socle', () => {
  const now = nowText();
  assert.match(now, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}/, now);
  assert.ok(!now.includes('T') && !now.includes('Z'), 'ni T ni Z : format compare directement en SQL');
});

test('les horodatages se comparent correctement en texte', () => {
  // Le filtrage SQL repose sur une comparaison lexicographique : elle doit
  // coincider avec l'ordre chronologique, ce que garantit le format ISO tronque.
  assert.ok(past < nowText(), 'le passe precede maintenant');
  assert.ok(nowText() < future, 'maintenant precede le futur');
  assert.ok('2020-01-02 00:00:00' > '2020-01-01 23:59:59');
  assert.ok('2020-10-01 00:00:00' > '2020-09-30 00:00:00');
});
