/*
 * @id     staff.arrets.test
 * @do     tester_arrets
 * @role   test
 * @layer  domaine
 * @human  Tests : origine des arrêts, garde « hors tour », bornes de la rotation par lignée.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arretHumain, bornesRotation, decisionFinTour, deciderRotation, nomDeLignee, ROTATION_DEFAUT } from './arrets';

test('arrêt humain : humain ou origine inconnue ; le reste est système', () => {
  assert.equal(arretHumain('humain'), true);
  assert.equal(arretHumain(null), true);
  assert.equal(arretHumain(undefined), true);
  for (const o of ['budget', 'rotation', 'renouvellement', 'veilleur', 'plafond', 'quota', 'processus']) assert.equal(arretHumain(o), false, o);
});

test('fin de tour : budget dépassé → arrêt, différé si un tour est déjà enchaîné', () => {
  assert.equal(decisionFinTour('depasse', false), 'arreter');
  assert.equal(decisionFinTour('depasse', true), 'differer');
  assert.equal(decisionFinTour('alerte', true), 'continuer');
  assert.equal(decisionFinTour('ok', false), 'continuer');
});

test('rotation : bornes par défaut, bornées, jamais illimitées', () => {
  assert.deepEqual(bornesRotation(undefined), ROTATION_DEFAUT);
  assert.deepEqual(bornesRotation({ max_par_jour: 3, plafond_tokens_lignee: 2_000_000 }), { max_par_jour: 3, plafond_tokens_lignee: 2_000_000 });
  assert.equal(bornesRotation({ max_par_jour: 0 }).max_par_jour, ROTATION_DEFAUT.max_par_jour);
  assert.equal(bornesRotation({ plafond_tokens_lignee: 0 }).plafond_tokens_lignee, ROTATION_DEFAUT.plafond_tokens_lignee);
  assert.equal(bornesRotation({ max_par_jour: 999 }).max_par_jour, ROTATION_DEFAUT.max_par_jour);
});

test('rotation : max par jour sur 24 h glissantes et plafond de la lignée', () => {
  const H = 3_600_000, t = Date.UTC(2026, 11, 1, 12);
  const b = { max_par_jour: 2, plafond_tokens_lignee: 1_000_000 };
  assert.deepEqual(deciderRotation(b, [], 0, t), { ok: true });
  assert.equal(deciderRotation(b, [t - H, t - 2 * H], 0, t).ok, false);
  assert.deepEqual(deciderRotation(b, [t - 25 * H, t - 30 * H, t - H], 0, t), { ok: true }); // les anciennes sortent de la fenêtre
  const r = deciderRotation(b, [], 1_000_000, t);
  assert.equal(r.ok, false);
  assert.match((r as any).raison, /lignée/);
});

test('lignée : nom de base d’une archive de renouvellement', () => {
  assert.equal(nomDeLignee('sn-dev-avant-202611302215'), 'sn-dev');
  assert.equal(nomDeLignee('sn-dev'), 'sn-dev');
  assert.equal(nomDeLignee('a-avant-b'), 'a-avant-b');
});
