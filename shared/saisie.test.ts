/*
 * @id     staff.shared.saisie.tests
 * @do     tester_saisie
 * @role   test
 * @layer  test
 * @human  Staff : tests de la normalisation des noms et de la traduction des erreurs zod.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { normaliserNom, proposerNom, traduireIssues, lireErreurZod } from './saisie';

test('normaliserNom : minuscules, accents, espaces, tirets, longueur', () => {
  assert.equal(normaliserNom('Coordinateur Équipe'), 'coordinateur-equipe');
  assert.equal(normaliserNom('  Été --- Œuvre__2 !'), 'ete-oeuvre-2');
  assert.equal(normaliserNom('2e équipe'), 's-2e-equipe');
  assert.equal(normaliserNom('a'.repeat(50)).length, 31);
  assert.equal(normaliserNom('abc-'.repeat(10)).endsWith('-'), false);
  assert.equal(normaliserNom(''), '');
});

test('proposerNom : rôle + équipe, suffixe unique', () => {
  assert.equal(proposerNom('developpeur', 'studio-demo', []), 'studio-demo-developpeur');
  assert.equal(proposerNom('chef-projet', '', ['chef-projet']), 'chef-projet-2');
  assert.equal(proposerNom(null, null, []), 'session');
});

test('traduireIssues : messages français, jamais de JSON', () => {
  const S = z.object({ nom: z.string().regex(/^[a-z]+$/, 'nom : minuscules'), dossier: z.string(), budget: z.number().min(1), mission: z.string().max(3) });
  const r = S.safeParse({ nom: 'A', budget: 0, mission: 'abcd' });
  assert.equal(r.success, false);
  const t = traduireIssues((r as any).error.issues);
  assert.equal(t.champs.nom, 'minuscules');
  assert.equal(t.champs.dossier, 'obligatoire');
  assert.equal(t.champs.budget, 'au moins 1');
  assert.equal(t.champs.mission, '3 caractères au plus');
  assert.match(t.message, /^Nom : minuscules ; Dossier : obligatoire/);
  assert.doesNotMatch(t.message, /[\[{]/);
  assert.equal(lireErreurZod(JSON.stringify((r as any).error.issues))?.champs.nom, 'minuscules');
  assert.equal(lireErreurZod('autre erreur'), null);
});
