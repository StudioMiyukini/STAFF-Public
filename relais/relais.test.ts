/*
 * @id     staff.relais.tests
 * @do     tester_environnement_sessions
 * @role   test
 * @layer  test
 * @human  Staff : l'environnement des sessions Claude est en liste blanche (jamais l'agent SSH, les jetons de Claude Code ou les variables PM2 du relais).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cheminSession, environnementSession } from './adaptateur-claude';

test('environnement des sessions Claude : liste blanche', () => {
  const source = { HOME: '/home/m', USER: 'm', LANG: 'fr_FR.UTF-8', SSH_AUTH_SOCK: '/run/user/1000/gcr/ssh', CLAUDE_CODE_MESSAGING_TOKEN: 'x', PM2_HOME: '/h', DATABASE_URL: 'pg://', SECRET: 's', PATH: '/home/m/.cargo/bin:/usr/bin' };
  const env = environnementSession({ EQ_TOKEN: 't', EQ_SESSION: 'cm', CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', SNS_TOKEN: 'j', SSH_AUTH_SOCK: '/x', CLAUDE_CODE_OAUTH_TOKEN: 'z' }, '/eq:/usr/bin', source);
  assert.deepEqual(Object.keys(env).sort(), ['CLAUDE_CODE_DISABLE_AUTO_MEMORY', 'CLAUDE_CODE_DISABLE_CLAUDE_MDS', 'EQ_SESSION', 'EQ_TOKEN', 'HOME', 'LANG', 'PATH', 'SNS_TOKEN', 'USER']);
  assert.equal(env.PATH, '/eq:/usr/bin');
});

test('environnement : variables de session en liste blanche (familles de détournement refusées)', () => {
  const env = environnementSession({ EQ_TOKEN: 't', SNS_TOKEN: 'j', PATH: '/x', LD_PRELOAD: '/x.so', NODE_OPTIONS: '--require x', BASH_ENV: '/x', GIT_SSH_COMMAND: 'x', HTTPS_PROXY: 'http://x', ANTHROPIC_MODEL: 'fable', minuscule: 'x' }, '/eq:/usr/bin', {});
  assert.deepEqual(Object.keys(env).sort(), ['CLAUDE_CODE_DISABLE_CLAUDE_MDS', 'EQ_TOKEN', 'PATH', 'SNS_TOKEN']);
  assert.equal(env.PATH, '/eq:/usr/bin');
});

test('environnement Codex : variables de session filtrées comme pour Claude', async () => {
  const { variablesSessionCodex } = await import('./adaptateur-codex');
  const env = variablesSessionCodex({ EQ_TOKEN: 't', EQ_HUB: 'h', EQ_SESSION: 's', SNS_TOKEN: 'j', LD_PRELOAD: '/x.so', DYLD_INSERT_LIBRARIES: '/x', NODE_OPTIONS: '--require x', BASH_ENV: '/x', PYTHONPATH: '/x', GCONV_PATH: '/x', IFS: ' ', PATH: '/x', minuscule: 'x' });
  assert.deepEqual(Object.keys(env).sort(), ['EQ_HUB', 'EQ_SESSION', 'EQ_TOKEN', 'SNS_TOKEN']);
});

test('PATH des sessions : eq, puis système, ~/.local/bin en dernier', () => {
  const p = cheminSession('/x/eq', '/home/u/.local/bin').split(':');
  assert.equal(p[0], '/x/eq');
  assert.equal(p[p.length - 1], '/home/u/.local/bin');
  assert.ok(p.indexOf('/usr/bin') < p.indexOf('/home/u/.local/bin'));
});
