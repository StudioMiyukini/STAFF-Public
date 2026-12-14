/*
 * @id     staff.ops.tests
 * @do     tester_acces_exploitation
 * @role   test
 * @layer  test
 * @human  Staff : l'accès d'exploitation n'existe qu'en boucle locale directe (jamais via le tunnel).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { estBoucleLocaleDirecte } from './ops';

test('boucle locale directe : oui sans en-tête de proxy, non dès que cloudflared est passé', () => {
  assert.equal(estBoucleLocaleDirecte('127.0.0.1', {}), true);
  assert.equal(estBoucleLocaleDirecte('::ffff:127.0.0.1', {}), true);
  assert.equal(estBoucleLocaleDirecte('::1', {}), true);
  assert.equal(estBoucleLocaleDirecte('127.0.0.1', { 'cf-connecting-ip': '203.0.113.5' }), false);
  assert.equal(estBoucleLocaleDirecte('127.0.0.1', { 'x-forwarded-for': '203.0.113.5' }), false);
  assert.equal(estBoucleLocaleDirecte('127.0.0.1', { 'cf-ray': 'abc' }), false);
  assert.equal(estBoucleLocaleDirecte('192.168.1.20', {}), false);
});

import { verifierTunnel } from './ops';
test('verifierTunnel : en-têtes d’IP crus seulement avec le secret posé par Cloudflare', () => {
  process.env.STAFF_TUNNEL_SECRET = 's'.repeat(43);
  const req = (h: Record<string, string>) => ({ headers: { ...h }, socket: { remoteAddress: '127.0.0.1' } }) as any;
  const a = req({ 'x-staff-tunnel': 's'.repeat(43), 'cf-connecting-ip': '203.0.113.9', 'x-forwarded-for': '203.0.113.9' });
  verifierTunnel(a, {} as any, () => {});
  assert.equal(a.tunnelVerifie, true); assert.equal(a.headers['cf-connecting-ip'], '203.0.113.9'); assert.equal(a.headers['x-staff-tunnel'], undefined);
  const b = req({ 'cf-connecting-ip': '203.0.113.9', 'x-forwarded-for': '203.0.113.9' }); // agent local qui falsifie
  verifierTunnel(b, {} as any, () => {});
  assert.equal(b.tunnelVerifie, false); assert.equal(b.headers['cf-connecting-ip'], undefined); assert.equal(b.headers['x-forwarded-for'], undefined);
  assert.equal(estBoucleLocaleDirecte('127.0.0.1', b.headers), false); // jamais « local direct » s'il a tenté de se faire passer pour le tunnel
  const c = req({}); verifierTunnel(c, {} as any, () => {});
  assert.equal(estBoucleLocaleDirecte('127.0.0.1', c.headers), true);
});

import fs from 'node:fs';
test('secrets d’agent : liste blanche, refus en dur', async () => {
  const f = '/tmp/staff-test-secrets-agents.list';
  fs.writeFileSync(f, '# test\n/opt/staff/.secrets/sns-hub-demo-cm.token\n/opt/staff/.secrets/staff-ops.token\n');
  process.env.STAFF_SECRETS_AGENTS_LIST = f;
  const { refusSecretAgent } = await import('./secrets-agents');
  assert.equal(refusSecretAgent('/opt/staff/.secrets/sns-hub-demo-cm.token'), null);
  assert.match(refusSecretAgent('/opt/staff/.secrets/staff-ops.token')!, /jamais/);
  assert.match(refusSecretAgent('/opt/staff/.secrets/cloudflare.env')!, /jamais/);
  assert.match(refusSecretAgent('/opt/staff/.secrets/github.txt')!, /pas listé/);
  fs.rmSync(f);
});
