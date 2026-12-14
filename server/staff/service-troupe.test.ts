/*
 * @id     staff.tests_service_troupe
 * @do     verifier_pont_troupe
 * @role   test
 * @layer  interface
 * @human  Staff : service « troupe » — jeton 600, boucle locale + jeton exact, 3 routes seulement, plafond d'envoi, validation.
 */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import type { AddressInfo } from 'node:net';
import { assurerJetonServiceTroupe, verifierServiceTroupe, routeurServiceTroupe, ENTETE_SERVICE } from './service-troupe';

const DIR = path.resolve('.test-service-troupe', String(process.pid));
after(() => fs.rmSync(DIR, { recursive: true, force: true }));

test('jeton : créé en 600, jamais réécrit ; vérification boucle locale + jeton exact', () => {
  const f = assurerJetonServiceTroupe(path.join(DIR, 'staff', 'service-troupe'));
  assert.equal(fs.statSync(f).mode & 0o777, 0o600);
  const j = fs.readFileSync(f, 'utf8').trim();
  assurerJetonServiceTroupe(f);
  assert.equal(fs.readFileSync(f, 'utf8').trim(), j);
  assert.ok(verifierServiceTroupe('127.0.0.1', { [ENTETE_SERVICE]: j }, j));
  assert.ok(!verifierServiceTroupe('127.0.0.1', { [ENTETE_SERVICE]: j.slice(1) + 'x' }, j));
  assert.ok(!verifierServiceTroupe('127.0.0.1', {}, j));
  assert.ok(!verifierServiceTroupe('10.0.0.2', { [ENTETE_SERVICE]: j }, j));
  assert.ok(!verifierServiceTroupe('127.0.0.1', { [ENTETE_SERVICE]: j, 'cf-connecting-ip': '1.2.3.4' }, j)); // via le tunnel
  assert.ok(!verifierServiceTroupe('127.0.0.1', { [ENTETE_SERVICE]: '' }, null));
});

test('routes : équipes, messages vers troupe, envoi plafonné ; rien d\'autre', async () => {
  const fichierJeton = assurerJetonServiceTroupe(path.join(DIR, 'staff2', 'service-troupe'));
  const j = fs.readFileSync(fichierJeton, 'utf8').trim();
  const emis: [string, string][] = [];
  const app = express();
  app.use('/v1/service', routeurServiceTroupe({
    fichierJeton, plafonds: { minute: 2, heure: 10, jour: 10 },
    sessions: async () => [
      { nom: 'troupe-lead', equipe: 'troupe', role: 'lead-dev', etat: 'au_travail', tache: 'T1', projet: null, maj_le: 'x' },
      { nom: 'veille', equipe: null, role: null, etat: 'attente', tache: null, projet: null, maj_le: 'x' },
    ],
    messagesVersTroupe: async (depuis) => [{ id: depuis + 1, de: 'troupe-lead', corps: 'réponse', repond_a: null, fil: null, cree_le: 'x' }],
    emettreDeTroupe: async (a, corps) => { if (a === 'fantome') throw new Error('err dest fantome introuvable'); emis.push([a, corps]); return 42; },
  }));
  const srv = app.listen(0, '127.0.0.1');
  await new Promise((ok) => srv.once('listening', ok));
  const base = `http://127.0.0.1:${(srv.address() as AddressInfo).port}/v1/service`;
  const h = { [ENTETE_SERVICE]: j, 'content-type': 'application/json' };
  try {
    assert.equal((await fetch(`${base}/equipes`)).status, 401);
    assert.equal((await fetch(`${base}/equipes`, { headers: { [ENTETE_SERVICE]: 'faux' } })).status, 401);
    const eq = await (await fetch(`${base}/equipes`, { headers: h })).json();
    assert.deepEqual(eq.map((e: { nom: string }) => e.nom), ['troupe', 'sans équipe']);
    assert.deepEqual(await (await fetch(`${base}/messages?depuis=7`, { headers: h })).json(), [{ id: 8, de: 'troupe-lead', corps: 'réponse', repond_a: null, fil: null, cree_le: 'x' }]);
    assert.equal((await fetch(`${base}/messages?depuis=-3`, { headers: h })).status, 400);
    const envoi = (a: string, corps: string) => fetch(`${base}/messages`, { method: 'POST', headers: h, body: JSON.stringify({ a, corps }) });
    assert.equal((await envoi('../x', 'bonjour')).status, 400);
    assert.equal((await envoi('troupe-lead', ' ')).status, 400);
    assert.deepEqual(await (await envoi('troupe-lead', 'bonjour')).json(), { id: 42 });
    assert.match((await (await envoi('fantome', 'x')).json()).error, /introuvable/);
    assert.equal((await envoi('troupe-lead', 'encore')).status, 429); // plafond 2/min atteint
    assert.deepEqual(emis, [['troupe-lead', 'bonjour']]);
    // Quota Claude (Troupe #55) : lecture seule, derrière le jeton.
    assert.equal((await fetch(`${base}/quota`)).status, 401);
    assert.deepEqual(await (await fetch(`${base}/quota`, { headers: h })).json(), {});
    // Aucune autre route : ni permissions, ni sessions, ni démarrage.
    for (const [m, u] of [['GET', '/permissions'], ['POST', '/sessions/1/demarrer'], ['GET', '/interdits']]) {
      assert.equal((await fetch(base + u, { method: m, headers: h })).status, 404);
    }
  } finally { srv.close(); }
});
