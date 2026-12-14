/*
 * @id     cmscore.capabilities.tests
 * @do     tester_groupes_de_capacites
 * @role   test
 * @layer  test
 * @human  Socle CMS-CORE : essais des groupes de capacités partagés (client et serveur).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  FEATURES, FEATURE_KEYS, CORE_CAPABILITIES, CAPABILITY_GROUPS, PROFILES,
  resolveFlags, flagsForProfile, defaultFlags, can, ROLE_PERMISSIONS,
  type FeatureFlags, type FeatureKey,
} from './capabilities';

// ===== Integrite du registre =====

test('chaque module a une cle unique', () => {
  assert.equal(new Set(FEATURE_KEYS).size, FEATURE_KEYS.length);
});

test('chaque module appartient a un groupe declare', () => {
  const groups = new Set(CAPABILITY_GROUPS.map(g => g.key));
  for (const f of FEATURES) {
    assert.ok(groups.has(f.group), `groupe inconnu pour « ${f.key} » : ${f.group}`);
  }
  for (const c of CORE_CAPABILITIES) {
    assert.ok(groups.has(c.group), `groupe inconnu pour le noyau « ${c.key} »`);
  }
});

test('les dependances declarees pointent vers des modules existants', () => {
  for (const f of FEATURES) {
    for (const dep of f.requires ?? []) {
      assert.ok(FEATURE_KEYS.includes(dep), `« ${f.key} » depend de « ${dep} », inconnu`);
    }
  }
});

test('aucun module ne se depend de lui-meme', () => {
  for (const f of FEATURES) {
    assert.ok(!(f.requires ?? []).includes(f.key), `« ${f.key} » depend de lui-meme`);
  }
});

test('chaque module documente ce qu il ouvre', () => {
  for (const f of FEATURES) {
    assert.ok(f.label.length > 0, `libelle manquant : ${f.key}`);
    assert.ok(f.description.length > 20, `description trop courte : ${f.key}`);
  }
});

// ===== Cloture des dependances =====

test('un module dont la dependance est eteinte est eteint', () => {
  const flags = { ...defaultFlags(), blog: false, comments: true } as FeatureFlags;
  assert.equal(resolveFlags(flags).comments, false);
});

test('un module dont la dependance est active reste actif', () => {
  const flags = { ...defaultFlags(), blog: true, comments: true } as FeatureFlags;
  assert.equal(resolveFlags(flags).comments, true);
});

test('resolveFlags est idempotent', () => {
  const once = resolveFlags({ ...defaultFlags(), blog: false, comments: true } as FeatureFlags);
  assert.deepEqual(resolveFlags(once), once);
});

test('resolveFlags ne modifie pas l objet fourni', () => {
  const input = { ...defaultFlags(), blog: false, comments: true } as FeatureFlags;
  resolveFlags(input);
  assert.equal(input.comments, true, 'l entree doit rester intacte');
});

// ===== Profils =====

test('chaque profil n active que des modules connus', () => {
  for (const p of PROFILES) {
    for (const key of p.modules) {
      assert.ok(FEATURE_KEYS.includes(key as FeatureKey), `profil « ${p.key} » : module inconnu « ${key} »`);
    }
  }
});

test('un profil produit un drapeau pour chaque module', () => {
  for (const p of PROFILES) {
    const flags = flagsForProfile(p.key);
    assert.deepEqual(Object.keys(flags).sort(), [...FEATURE_KEYS].sort(), `profil ${p.key}`);
  }
});

test('les profils respectent les dependances', () => {
  for (const p of PROFILES) {
    const flags = flagsForProfile(p.key);
    for (const f of FEATURES) {
      if (!flags[f.key]) continue;
      for (const dep of f.requires ?? []) {
        assert.ok(flags[dep], `profil « ${p.key} » : « ${f.key} » actif mais « ${dep} » eteint`);
      }
    }
  }
});

test('le profil minimal n active aucun module de commerce', () => {
  const flags = flagsForProfile('minimal');
  assert.equal(flags.shop, false);
  assert.equal(flags.quotes, false);
});

test('le profil boutique active la boutique et les comptes', () => {
  const flags = flagsForProfile('boutique');
  assert.equal(flags.shop, true);
  assert.equal(flags.accounts, true);
});

test('un profil inconnu retombe sur « site » sans lever', () => {
  const flags = flagsForProfile('inexistant' as never);
  assert.deepEqual(flags, flagsForProfile('site'));
});

// ===== Roles =====

test('le proprietaire a toutes les permissions', () => {
  for (const perm of ROLE_PERMISSIONS.owner) {
    assert.ok(can('owner', perm), `owner devrait avoir ${perm}`);
  }
});

test('un editeur ne gere ni les comptes ni les reglages', () => {
  assert.equal(can('editor', 'users.manage'), false);
  assert.equal(can('editor', 'settings.manage'), false);
  assert.equal(can('editor', 'content.write'), true);
});

test('un auteur ecrit mais ne publie pas et ne supprime pas', () => {
  assert.equal(can('author', 'content.write'), true);
  assert.equal(can('author', 'content.publish'), false);
  assert.equal(can('author', 'content.delete'), false);
});

test('un lecteur n a aucun droit d ecriture', () => {
  assert.equal(can('viewer', 'content.read'), true);
  assert.equal(can('viewer', 'content.write'), false);
});

test('un role inconnu ou absent ne donne aucun droit', () => {
  assert.equal(can(undefined, 'content.read'), false);
  assert.equal(can('inexistant', 'content.read'), false);
});
