/*
 * @id     staff.relais.grok.tests
 * @do     tester_adaptateur_grok
 * @role   test
 * @layer  test
 * @human  Staff : adaptateur grok — arguments du CLI, environnement en liste blanche, cycle des tours (faux binaire), profil et lancement.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { AdaptateurGrok, argumentsGrok, environnementGrok, tourReussi, variablesSessionGrok, RULES_MAX, PROFIL_SANDBOX_DEFAUT } from './adaptateur-grok';
import type { ConfigSession } from './types';
import { validerProfil } from '../shared/roles/profil';
import { construireLancement } from '../shared/roles/lancement';

const cfg = (x: Partial<ConfigSession> = {}): ConfigSession => ({
  id: 1, nom: 'g', cli: 'grok', dossier: os.tmpdir(), args: [], env: {}, consigne: 'Tu es un testeur.', reprise: null, premier: null, ...x,
});

test('grok : arguments (session neuve, reprise, modèle, interdits, consigne en --rules, jamais le texte du tour)', () => {
  const a = argumentsGrok(cfg({ grok: { model: 'grok-4.7', effort: 'high', interdits: ['Bash(rm*)', 'Edit(.env)'] } }), 'u-1', false);
  assert.deepEqual(a.slice(0, 6), ['--no-auto-update', '-p', '--output-format', 'streaming-json', '--permission-mode', 'bypassPermissions']);
  assert.equal(a[a.indexOf('-s') + 1], 'u-1');
  assert.ok(!a.includes('-r'));
  assert.equal(a[a.indexOf('-m') + 1], 'grok-4.7');
  assert.equal(a[a.indexOf('--effort') + 1], 'high');
  assert.deepEqual(a.filter((_, i) => a[i - 1] === '--deny'), ['Bash(rm*)', 'Edit(.env)']);
  assert.equal(a[a.indexOf('--rules') + 1], 'Tu es un testeur.');
  const b = argumentsGrok(cfg(), 'u-1', true);
  assert.equal(b[b.indexOf('-r') + 1], 'u-1');
  assert.ok(!b.includes('-s'));
  // Le mode plan bloque le full auto : remplacé par bypassPermissions.
  const c = argumentsGrok(cfg({ grok: { permission: 'plan' } }), 'u', false);
  assert.equal(c[c.indexOf('--permission-mode') + 1], 'bypassPermissions');
  assert.throws(() => argumentsGrok(cfg({ consigne: 'x'.repeat(RULES_MAX + 1) }), 'u', false), /trop longue/);
});

test('grok : bac à sable obligatoire (profil staff par défaut, profils sans confinement refusés)', () => {
  const sb = (x: string[]) => x[x.indexOf('--sandbox') + 1];
  assert.equal(sb(argumentsGrok(cfg(), 'u', false)), PROFIL_SANDBOX_DEFAUT);
  assert.equal(sb(argumentsGrok(cfg({ grok: { sandbox: 'strict' } }), 'u', false)), 'strict');
  for (const s of ['off', 'disabled', 'DevBox', 'none']) {
    assert.throws(() => argumentsGrok(cfg({ grok: { sandbox: s } }), 'u', false), /refusé/);
  }
});

test('grok : environnement en liste blanche, sans clé xAI, MCP de Claude coupés, ~/.local/bin en dernier', () => {
  assert.deepEqual(Object.keys(variablesSessionGrok({ EQ_TOKEN: 't', SNS_TOKEN: 'j', XAI_API_KEY: 'k', GROK_HOME: '/x', LD_PRELOAD: '/x.so', NODE_OPTIONS: 'x' })).sort(), ['EQ_TOKEN', 'SNS_TOKEN']);
  const env = environnementGrok(cfg({ env: { EQ_TOKEN: 't', XAI_API_KEY: 'k' } }), { HOME: '/home/u', PATH: '/home/u/.local/bin:/usr/bin', SSH_AUTH_SOCK: '/s', DATABASE_URL: 'pg://' }, '/x/eq');
  assert.deepEqual(Object.keys(env).sort(), ['EQ_TOKEN', 'GROK_CLAUDE_MCPS_ENABLED', 'GROK_CURSOR_MCPS_ENABLED', 'HOME', 'PATH']);
  assert.equal(env.GROK_CLAUDE_MCPS_ENABLED, '0');
  assert.deepEqual(env.PATH.split(':'), ['/x/eq', '/usr/bin', '/home/u/.local/bin']);
});

test('grok : fin de tour réussie seulement sur end_turn', () => {
  assert.equal(tourReussi('end_turn'), true);
  for (const r of ['max_tokens', 'refusal', 'cancelled', 'hook_stopped', 'inconnu', undefined]) assert.equal(tourReussi(r), false);
});

/** Faux CLI grok : journalise ses arguments et son entrée, émet un tour streaming-json complet. */
function fauxGrok(): { dir: string; journal: string } {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'staff-faux-grok-'));
  const journal = path.join(dir, 'appels.jsonl');
  const bin = path.join(dir, 'grok');
  fs.writeFileSync(bin, `#!/usr/bin/env node
const fs = require('fs');
let entree = '';
process.stdin.on('data', (d) => { entree += d; });
process.stdin.on('end', () => {
  const args = process.argv.slice(2);
  fs.appendFileSync(${JSON.stringify(journal)}, JSON.stringify({ args, entree, xai: process.env.XAI_API_KEY ?? null, cwd: process.cwd() }) + '\\n');
  const sid = args[args.indexOf(args.includes('-s') ? '-s' : '-r') + 1];
  const o = (x) => process.stdout.write(JSON.stringify(x) + '\\n');
  o({ type: 'text', data: 'Bonjour ' });
  o({ type: 'tool_call', toolCallId: 'c1', toolName: 'read_file', rawInput: { path: 'a.txt' } });
  o({ type: 'text', data: 'fini' });
  o({ type: 'usage', usage: { input_tokens: 100, cache_read_input_tokens: 900, output_tokens: 5 } });
  o({ type: 'end', stopReason: 'end_turn', sessionId: sid, usage: { input_tokens: 100, output_tokens: 5, cache_read_input_tokens: 900, cache_creation_input_tokens: 0 }, total_cost_usd: 0.2 });
});
`, { mode: 0o755 });
  return { dir, journal };
}

test('grok : cycle de session avec un faux CLI (deux tours, reprise par UUID, arrêt propre)', async () => {
  const { dir, journal } = fauxGrok();
  const avant = process.env.STAFF_GROK_BIN;
  process.env.STAFF_GROK_BIN = path.join(dir, 'grok');
  try {
    const evs: Array<Record<string, any>> = [];
    let fin!: () => void;
    const finie = new Promise<void>((ok) => { fin = ok; });
    let tours = 0;
    let a!: AdaptateurGrok;
    a = new AdaptateurGrok(cfg({ dossier: dir, premier: 'premier tour', env: { EQ_TOKEN: 't', XAI_API_KEY: 'k' } }), (ev) => {
      evs.push(ev);
      if (ev.type === 'tour_fin' && ++tours === 1) setImmediate(() => a.envoyer('second tour', [7]));
      if (ev.type === 'tour_fin' && tours === 2) setTimeout(() => a.arreter(), 50);
      if (ev.type === 'fin') fin();
    });
    a.demarrer();
    await finie;
    const types = evs.map((e) => e.type);
    assert.equal(types[0], 'init');
    const sid = evs[0].cli_session_id as string;
    assert.match(sid, /^[0-9a-f-]{36}$/);
    assert.deepEqual(evs.filter((e) => e.type === 'texte').map((e) => e.texte), ['Bonjour ', 'fini', 'Bonjour ', 'fini']);
    assert.equal(evs.find((e) => e.type === 'outil')?.nom, 'read_file');
    const usages = evs.filter((e) => e.type === 'usage');
    assert.equal(usages.length, 2);
    assert.equal(usages[0].cout_usd, 0); // abonnement : l'équivalent API du CLI n'est pas compté
    assert.equal(evs.find((e) => e.type === 'contexte')?.tokens, 1000);
    assert.deepEqual(evs.filter((e) => e.type === 'tour_fin').map((e) => e.erreur), [false, false]);
    assert.deepEqual(evs.find((e) => e.type === '__livre')?.messages, [7]);
    assert.deepEqual(evs.at(-1), { type: 'fin', code: 0, stderr: '' });
    const appels = fs.readFileSync(journal, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(appels.length, 2);
    assert.equal(appels[0].args[appels[0].args.indexOf('-s') + 1], sid);
    assert.equal(appels[1].args[appels[1].args.indexOf('-r') + 1], sid);
    assert.equal(appels[0].entree, 'premier tour');
    assert.equal(appels[1].entree, 'second tour');
    assert.equal(appels[0].xai, null); // jamais de bascule sur l'API payante
    assert.equal(fs.realpathSync(appels[0].cwd), fs.realpathSync(dir));
  } finally {
    if (avant === undefined) delete process.env.STAFF_GROK_BIN; else process.env.STAFF_GROK_BIN = avant;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('grok : binaire absent → erreur et tour clos, puis arrêt en fin 0', async () => {
  const avant = process.env.STAFF_GROK_BIN;
  process.env.STAFF_GROK_BIN = '/nexiste/pas/grok';
  try {
    const evs: Array<Record<string, any>> = [];
    const a = new AdaptateurGrok(cfg({ premier: 'x' }), (ev) => evs.push(ev));
    a.demarrer();
    await new Promise((ok) => setTimeout(ok, 300));
    assert.ok(evs.some((e) => e.type === 'erreur' && /lancement grok/.test(e.message)));
    assert.equal(evs.filter((e) => e.type === 'tour_fin').length, 1);
    assert.equal(evs.find((e) => e.type === 'tour_fin')?.erreur, true);
    a.arreter();
    assert.deepEqual(evs.at(-1), { type: 'fin', code: 0, stderr: '' });
  } finally {
    if (avant === undefined) delete process.env.STAFF_GROK_BIN; else process.env.STAFF_GROK_BIN = avant;
  }
});

test('grok : profil de rôle valide et lancement', () => {
  const base = { id: 'testeur-grok', nom: 'Testeur', cli: 'grok', modele: 'grok-4.7', effort: 'medium', consigne: ['Tu es un testeur.'], budget: { tokens_session: 1000, tokens_tache: 100 }, outils: { autorises: [], interdits: ['Bash(rm*)'] } };
  const v = validerProfil(base);
  assert.equal(v.ok, true);
  assert.equal(validerProfil({ ...base, modele: 'gpt-6.2-sol' }).ok, false);
  assert.equal(validerProfil({ ...base, effort: 'max' }).ok, false);
  if (!v.ok) return;
  const l = construireLancement(v.profil, 'mission');
  assert.equal(l.cli, 'grok');
  if (l.cli !== 'grok') return;
  assert.equal(l.model, 'grok-4.7');
  assert.deepEqual(l.interdits, ['Bash(rm*)']);
  assert.match(l.consigne, /Mission :\nmission/);
});
