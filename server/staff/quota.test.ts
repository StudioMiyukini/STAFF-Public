/*
 * @id     staff.quota.tests
 * @do     tester_quota
 * @role   test
 * @layer  test
 * @human  Staff : tests du quota — lecture d'un rate_limit_event simulé (Claude) et des rateLimits Codex, alerte 75 %, mode manuel 90 %, réarmement, règle des permissions en mode manuel.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fenetresClaude, fenetresCodex, evaluer, fenetreExpiree, ligneQuota, type EtatFournisseur } from './quota';
import { enManuel, deciderPermission } from './permissions';

/** rate_limit_event tel qu'émis par claude 2.1.322 en stream-json (valeurs simulées). */
const evenement = (cinq: number, sept: number) => ({
  type: 'rate_limit_event',
  rate_limit_info: {
    status: 'allowed', resetsAt: 1796292000, rateLimitType: 'seven_day', overageStatus: 'rejected', isUsingOverage: false,
    unifiedWindows: { five_hour: { utilization: cinq, resetsAt: 1796000000, status: 'allowed' }, seven_day: { utilization: sept, resetsAt: 1796292000, status: 'allowed' } },
  },
});
const vide = (): EtatFournisseur => ({ fenetres: {}, manuel: { actif: false, depuis: null, fenetre: null, pourcent: null }, acquits: {}, alertes: [] });

test('fenetresClaude : five_hour et seven_day en pourcents depuis un rate_limit_event simulé', () => {
  const f = fenetresClaude(evenement(0.42, 0.61).rate_limit_info);
  assert.deepEqual(f.map((x) => [x.fenetre, x.pourcent, x.reinit]), [['five_hour', 42, 1796000000], ['seven_day', 61, 1796292000]]);
  // Forme ancienne : utilization au premier niveau seulement.
  assert.deepEqual(fenetresClaude({ status: 'allowed_warning', rateLimitType: 'five_hour', utilization: 0.8, resetsAt: 5 }).map((x) => [x.fenetre, x.pourcent]), [['five_hour', 80]]);
  assert.deepEqual(fenetresClaude(undefined), []);
  assert.deepEqual(fenetresClaude({ status: 'allowed' }), []);
});

test('fenetresCodex : primary (5 h) et secondary (7 j) d’après la durée', () => {
  const f = fenetresCodex({ primary: { usedPercent: 91, windowDurationMins: 300, resetsAt: 10 }, secondary: { usedPercent: 12, windowDurationMins: 10080, resetsAt: 20 } });
  assert.deepEqual(f.map((x) => [x.fenetre, x.pourcent]), [['five_hour', 91], ['seven_day', 12]]);
  assert.deepEqual(fenetresCodex({ primary: { usedPercent: 5 } }).map((x) => x.fenetre), ['five_hour']);
  assert.deepEqual(fenetresCodex(null), []);
});

test('evaluer : rien sous 75 %, alerte une fois à 75 %, mode manuel à 90 %', () => {
  const e = vide();
  const [cinq] = fenetresClaude(evenement(0.5, 0.1).rate_limit_info);
  assert.deepEqual(evaluer(e, cinq!, 0), []);
  const a = fenetresClaude(evenement(0.76, 0.1).rate_limit_info)[0]!;
  assert.deepEqual(evaluer(e, a, 0), ['alerte']);
  e.alertes.push(`${a.fenetre}@${a.reinit}`);
  assert.deepEqual(evaluer(e, { ...a, pourcent: 80 }, 0), [], 'une seule alerte par fenêtre et par période');
  assert.deepEqual(evaluer(e, { ...a, pourcent: 90 }, 0), ['manuel']);
  e.manuel = { actif: true, depuis: 'x', fenetre: a.fenetre, pourcent: 90 };
  assert.deepEqual(evaluer(e, { ...a, pourcent: 95 }, 0), [], 'déjà en mode manuel');
});

test('evaluer : après la sortie par l’opérateur, pas de réenclenchement avant +5 points ou la période suivante', () => {
  const e = vide();
  const w = { fenetre: 'five_hour', pourcent: 91, reinit: 100 };
  e.alertes.push('five_hour@100');
  e.acquits.five_hour = { pourcent: 91, reinit: 100 };
  assert.deepEqual(evaluer(e, { ...w, pourcent: 93 }, 0), []);
  assert.deepEqual(evaluer(e, { ...w, pourcent: 96 }, 0), ['manuel']);
  assert.deepEqual(evaluer(e, { ...w, reinit: 200, pourcent: 90 }, 0), ['manuel', 'alerte'], 'nouvelle période : réarmé');
});

test('quota : une fenêtre dont la réinitialisation est passée est ignorée', () => {
  const e = vide();
  const w = { fenetre: 'five_hour', pourcent: 97, reinit: 1000 };
  assert.equal(fenetreExpiree(w, 2000), true);
  assert.equal(fenetreExpiree(w, 500), false);
  assert.equal(fenetreExpiree({ reinit: null }, 2000), false, 'sans date : jamais périmée');
  assert.deepEqual(evaluer(e, w, 2000), [], 'mesure périmée : ni alerte ni mode manuel');
  assert.deepEqual(evaluer(e, w, 500), ['manuel', 'alerte'], 'règle des 90 % inchangée pour une fenêtre en cours');
});

test('ligneQuota : texte lisible sans mesure', () => {
  assert.match(ligneQuota('claude'), /^Claude inconnu/);
});

test('enManuel : les actions repassent à l’humain, pas les lectures, la bouche ni les refus', () => {
  const ctx = { dossier: '/tmp/x', interdits: [] };
  const d = (outil: string, entree: Record<string, any>) => enManuel(deciderPermission(outil, entree, ctx), outil, entree).decision;
  assert.equal(d('Write', { file_path: '/tmp/x/a.md' }), 'humain');
  assert.equal(d('Bash', { command: 'npm test' }), 'humain');
  assert.equal(d('Agent', { prompt: 'x' }), 'humain');
  assert.equal(d('Read', { file_path: '/tmp/x/a.md' }), 'allow');
  assert.equal(d('Bash', { command: 'ls -la && git status' }), 'allow');
  assert.equal(d('Bash', { command: 'eq dire chef "ok"' }), 'allow');
  assert.equal(d('Bash', { command: 'cat /opt/staff/.secrets/x' }), 'deny');
});

import { enNuit, reveilleLaNuit } from './protocole';
test('enNuit : plage qui passe minuit, plage dans la journée, plage vide ou absente', () => {
  const n = { de: '20:00', a: '07:00' };
  assert.equal(enNuit(n, '19:59'), false);
  assert.equal(enNuit(n, '20:00'), true);
  assert.equal(enNuit(n, '23:30'), true);
  assert.equal(enNuit(n, '03:00'), true);
  assert.equal(enNuit(n, '06:59'), true);
  assert.equal(enNuit(n, '07:00'), false);
  assert.equal(enNuit({ de: '13:00', a: '14:00' }, '13:30'), true);
  assert.equal(enNuit({ de: '13:00', a: '14:00' }, '14:30'), false);
  assert.equal(enNuit({ de: '08:00', a: '08:00' }, '08:00'), false);
  assert.equal(enNuit(null, '03:00'), false);
  assert.equal(enNuit({ de: '8h', a: '9h' } as any, '08:30'), false);
});
test('reveilleLaNuit : seul un message adressé nommément réveille', () => {
  assert.equal(reveilleLaNuit('demo-lead', [{ a: '*' }, { a: '@studio-demo' }, { a: '@developpeur' }]), false);
  assert.equal(reveilleLaNuit('demo-lead', [{ a: '*' }, { a: 'demo-lead' }]), true);
});
