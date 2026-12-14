/*
 * @id     staff.roles.tests
 * @do     tester_profils_et_lancement
 * @role   test
 * @layer  test
 * @human  Staff : les fichiers roles/*.json sont valides, et construireLancement produit les bons arguments.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validerProfil, estimerTokens, champsModifies, dupliquerProfil, type Profil } from './profil';
import { construireLancement, consigneComplete, porteeMemoire, COMMUN_DEFAUT } from './lancement';

const DOSSIER = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../roles');
const fichiers = fs.readdirSync(DOSSIER).filter(f => f.endsWith('.json') && !f.startsWith('_'));
const charger = (f: string) => JSON.parse(fs.readFileSync(path.join(DOSSIER, f), 'utf8'));

test('roles/ : au moins les 11 rôles de base, tous valides, id = nom de fichier', () => {
  assert.ok(fichiers.length >= 11);
  for (const f of fichiers) {
    const r = validerProfil(charger(f));
    assert.ok(r.ok, `${f} : ${!r.ok ? r.erreurs.join(' ; ') : ''}`);
    if (r.ok) assert.equal(`${r.profil.id}.json`, f);
  }
});

test('rôles Studio-Démo présents, designer sur codex', () => {
  const studio = fichiers.map(charger).filter(p => p.etiquettes?.includes('studio-demo')).map(p => p.id).sort();
  assert.deepEqual(studio, ['auditeur', 'chef-projet', 'community-manager', 'designer', 'lead-dev', 'testeur']);
  assert.equal(charger('designer.json').cli, 'codex');
});

/**
 * Une règle « toujours autoriser » ne doit jamais ouvrir un interpréteur ou un outil capable de lire
 * ou d'envoyer un fichier arbitraire : ce serait un contournement de tous les interdits (secrets…).
 */
const JOKERS_DANGEREUX = [
  /^Bash\((node|tsx|deno|bun|python3?|perl|ruby|php|bash|sh|zsh|env|xargs|eval|exec)\b(?!.*mscm-index\.mjs)(?! \/opt\/outils\/design\.py chatgpt \*\)$)/,
  /^Bash\(npx (?!tsc --noEmit)/, /^Bash\(npm (?!(test|audit)\b|run (build|typecheck)\)$)/,
  /^Bash\((curl|wget|nc|ssh|scp|rsync|cp|mv|cat|less|head|tail|grep|rg|find|tar|zip|base64|dd|tee)\b/,
  /^Bash\((google-chrome|chromium|docker (compose|run|exec|cp)|cloudflared|pg_dump|psql)\b/,
  /^Bash\(pm2 (start|\*)/, /^Bash\(git diff\*\)$/, /^Bash\(git (config|-c)\b/, /^Bash\(\*\)$/, /^Bash$/,
];

test('aucun rôle n\'autorise d\'office un interpréteur ou un lecteur de fichiers arbitraire', () => {
  for (const f of fichiers) {
    for (const regle of (charger(f) as Profil).outils.autorises) {
      const motif = JOKERS_DANGEREUX.find(r => r.test(regle));
      assert.equal(motif, undefined, `${f} : « ${regle} » doit passer par l'approbation`);
    }
  }
});

test('outils maison : design.py seulement en « chatgpt », grok et depenses interdits', () => {
  for (const f of fichiers) {
    const p = charger(f) as Profil;
    if (!p.outils.autorises.some(r => r.includes('design.py'))) continue;
    assert.ok(p.outils.autorises.filter(r => r.includes('design.py')).every(r => r.includes('design.py chatgpt ')), f);
    for (const motif of ['Bash(*design.py grok*)', 'Bash(*design.py depenses*)', 'Bash(*.secrets*)']) {
      assert.ok(p.outils.interdits.includes(motif), `${f} : ${motif} manquant`);
    }
  }
});

test('consignes courtes (< 600 tokens chacune)', () => {
  for (const f of fichiers) {
    const p = charger(f) as Profil;
    assert.ok(estimerTokens(p.consigne.join('\n')) < 600, f);
  }
});

const base = (): Profil => {
  const r = validerProfil(charger('developpeur.json'));
  if (!r.ok) throw new Error(r.erreurs.join());
  return r.profil;
};

test('validation : refuse un modèle incohérent, un effort invalide et un secret dans env', () => {
  const p = base();
  assert.equal(validerProfil({ ...p, modele: 'gpt-6.2-sol' }).ok, false);
  assert.equal(validerProfil({ ...p, effort: 'turbo' }).ok, false);
  assert.equal(validerProfil({ ...p, env: { API_TOKEN: 'x' } }).ok, false);
  assert.equal(validerProfil({ ...p, cli: 'codex', modele: 'gpt-6.2-sol', codex: null }).ok, false);
  assert.equal(validerProfil({ ...p, id: 'Pas Bon' }).ok, false);
  assert.equal(validerProfil({ ...p, secrets_env: { SNS_TOKEN: '/opt/staff/.secrets/sns-hub-equipe-demo.token' } }).ok, true);
  assert.equal(validerProfil({ ...p, secrets_env: { SNS_TOKEN: '/etc/shadow' } }).ok, false);
  assert.equal(validerProfil({ ...p, secrets_env: { SNS_TOKEN: '/opt/staff/.secrets/../x' } }).ok, false);
});

test('lancement claude : modèle, effort, permission, outils, plugins, mémoire auto coupée', () => {
  const l = construireLancement(base(), { texte: 'Corriger le bouton', projet: 'demo' });
  assert.equal(l.cli, 'claude');
  if (l.cli !== 'claude') return;
  assert.deepEqual(l.args.slice(0, 6), ['--model', 'sonnet', '--effort', 'medium', '--permission-mode', 'acceptEdits']);
  const iA = l.args.indexOf('--allowedTools'), iI = l.args.indexOf('--disallowedTools');
  assert.ok(iA > 0 && iI > iA);
  assert.ok(l.args.slice(iI + 1).includes('Bash(git push*)'));
  assert.equal(l.env.CLAUDE_CODE_DISABLE_AUTO_MEMORY, '1');
  assert.equal(l.reglages.enabledPlugins['superpowers@claude-plugins-official'], true);
  assert.ok(l.consigne.startsWith(COMMUN_DEFAUT.regles[0]));
  assert.ok(l.consigne.endsWith('Mission :\nCorriger le bouton'));
  assert.ok(l.consigne.includes('mem.project.demo'));
});

test('lancement codex : paramètres app-server', () => {
  const r = validerProfil(charger('designer.json'));
  assert.ok(r.ok);
  if (!r.ok) return;
  const l = construireLancement(r.profil, 'Trois pistes de logo');
  assert.equal(l.cli, 'codex');
  if (l.cli !== 'codex') return;
  assert.equal(l.model, 'gpt-6.2-sol');
  assert.equal(l.sandbox, 'workspace-write');
  assert.equal(l.approvalPolicy, 'on-request');
  assert.equal(l.developerInstructions, l.consigne);
  assert.ok(l.consigne.includes('design.py'));
});

test('préfixe stable : deux missions du même rôle partagent tout sauf la mission', () => {
  const p = base();
  const a = consigneComplete(p, 'A'), b = consigneComplete(p, 'B');
  assert.equal(a.slice(0, -1), b.slice(0, -1));
});

test('portée mémoire : {projet} remplacé ou retiré', () => {
  const p = base();
  assert.deepEqual(porteeMemoire(p, null), ['mem.global.standards']);
  assert.deepEqual(porteeMemoire(p, 'mem.project.projet-a-outils')[0], 'mem.project.projet-a-outils');
});

test('utilitaires : estimation, champs modifiés, duplication', () => {
  assert.equal(estimerTokens(''), 0);
  assert.equal(estimerTokens('x'.repeat(36)), 10);
  assert.deepEqual(champsModifies({ a: 1, b: [1], version: 1 }, { a: 1, b: [2], c: 3, version: 2 }), ['b', 'c']);
  // jsonb réordonne les clés : ce n'est pas une modification.
  assert.deepEqual(champsModifies({ o: { x: 1, y: 2 } }, { o: { y: 2, x: 1 } }), []);
  const d = dupliquerProfil({ ...base(), version: 4 }, 'dev-front');
  assert.equal(d.id, 'dev-front');
  assert.equal(d.version, 1);
  assert.match(d.nom, /copie/);
});

test('consigne : pas de ligne « Rôle : » quand la consigne commence par « Tu es »', () => {
  const p = base();
  const avec = consigneComplete({ ...p, consigne: ['Tu es développeur.'] }, 'M');
  assert.ok(!avec.includes(`Rôle : ${p.nom}.`));
  const sans = consigneComplete({ ...p, consigne: ['Réalise les tâches.'] }, 'M');
  assert.ok(sans.includes(`Rôle : ${p.nom}.`));
});

import { validerProfilLibre } from './profil';
test('M1 : profil libre inline validé par le schéma des rôles (champs connus, mêmes contraintes)', () => {
  assert.equal(validerProfilLibre({ effort: 'medium', modele: 'sonnet', permission: 'acceptEdits' }).ok, true);
  assert.equal(validerProfilLibre({ modele: 'sonnet', consigne: 'texte libre' }).ok, true);
  assert.equal(validerProfilLibre({ modele: 'sonnet', inconnu: 1 }).ok, false);
  assert.equal(validerProfilLibre({ modele: 'claude-fable-1' }).ok, false);
  assert.equal(validerProfilLibre({ permission: 'plan' }).ok, false);
  assert.equal(validerProfilLibre({ env: { API_TOKEN: 'x' } }).ok, false);
  assert.equal(validerProfilLibre({ secrets_env: { X: '/etc/passwd' } }).ok, false);
  assert.equal(validerProfilLibre({ cli: 'codex', modele: 'gpt-6.2-sol', codex: { approbation: 'never', bac_a_sable: 'workspace-write', ecriture_en_plus: ['/opt/staff/.secrets'] } }).ok, false);
  assert.equal(validerProfilLibre('x').ok, false);
});
