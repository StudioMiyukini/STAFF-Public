/*
 * @id     staff.shared.confinement.tests
 * @do     tester_confinement
 * @role   test
 * @layer  test
 * @human  Staff : tests du confinement par chemins réels — liens symboliques sortants et intermédiaires, chemins inexistants, « .. », racine elle-même atteinte par un lien.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { confiner, estConfine, cheminReel } from './confinement';

const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'confine-')));
const d = path.join(base, 'session');
const dehors = path.join(base, 'dehors');
fs.mkdirSync(path.join(d, 'src'), { recursive: true });
fs.mkdirSync(dehors);
fs.writeFileSync(path.join(d, 'src/a.ts'), '');
fs.symlinkSync(dehors, path.join(d, 'sortie'));             // dossier lien vers l'extérieur
fs.symlinkSync(path.join(d, 'src'), path.join(d, 'raccourci')); // dossier lien vers l'intérieur
fs.symlinkSync(path.join(dehors, 'x.txt'), path.join(d, 'fichier-dehors.txt'));
fs.symlinkSync(path.join(d, 'src/a.ts'), path.join(d, 'fichier-dedans.ts'));
fs.symlinkSync(d, path.join(base, 'lien-session'));          // la racine atteinte par un lien

test('confiner : chemins ordinaires, existants ou non', () => {
  assert.equal(confiner(d, 'src/a.ts'), path.join(d, 'src/a.ts'));
  assert.equal(confiner(d, 'src/nouveau/b.ts'), path.join(d, 'src/nouveau/b.ts'));
  assert.equal(confiner(d, path.join(d, 'src/a.ts')), path.join(d, 'src/a.ts'));
  assert.ok(estConfine(d, '.'));
});

test('confiner : « .. » et chemins absolus extérieurs refusés', () => {
  assert.equal(estConfine(d, '../dehors/x.txt'), false);
  assert.equal(estConfine(d, '/etc/passwd'), false);
});

test('confiner : lien symbolique qui sort (dossier ou fichier) refusé, même pour une cible inexistante', () => {
  assert.equal(estConfine(d, 'sortie/patch.txt'), false);
  assert.equal(estConfine(d, 'sortie/sous/nouveau.txt'), false);
  assert.equal(estConfine(d, 'sortie'), false);
  assert.equal(estConfine(d, 'fichier-dehors.txt'), false);
});

test('confiner : lien intermédiaire refusé même vers l’intérieur ; lien final vers l’intérieur accepté', () => {
  assert.equal(estConfine(d, 'raccourci/a.ts'), false);
  assert.equal(estConfine(d, 'fichier-dedans.ts'), true);
});

test('confiner : racine donnée par un lien symbolique', () => {
  const r = path.join(base, 'lien-session');
  assert.equal(confiner(r, 'src/a.ts'), path.join(d, 'src/a.ts'));
  assert.equal(estConfine(r, 'sortie/x'), false);
});

test('cheminReel : ancêtre existant le plus profond', () => {
  assert.equal(cheminReel(path.join(base, 'lien-session/inexistant/z')), path.join(d, 'inexistant/z'));
});

test('confiner : lien pendant vers l’extérieur refusé (une écriture le suivrait)', () => {
  fs.symlinkSync(path.join(dehors, 'pas-encore', 'y.txt'), path.join(d, 'pendant.txt'));
  assert.equal(estConfine(d, 'pendant.txt'), false);
});

import { refusEcritureEnPlus } from './confinement';
test('M1 : ecriture_en_plus par chemin réel — racine, HOME, ancêtres et contenu des zones protégées refusés', () => {
  const H = '/home/u';
  const id = (p: string) => p;
  for (const d of ['/', '~/', '/home/u', '/opt/staff/app', '/opt/staff', '/opt/staff/.secrets', '/opt/staff/.secrets/x', '/opt', '/opt/staff/app/relais', '~/.ssh', '/home', '/opt/staff/.secrets-2']) {
    assert.ok(refusEcritureEnPlus(d, H, id), d);
  }
  for (const d of ['~/.codex', '/opt/staff/espace/studio-nuit', '/opt/staff/apps/autre', '/tmp/x']) assert.equal(refusEcritureEnPlus(d, H, id), null, d);
  // Lien symbolique vers une zone protégée : refusé par sa destination réelle.
  assert.ok(refusEcritureEnPlus('/tmp/lien', H, (p) => (p === '/tmp/lien' ? '/opt/staff/.secrets' : p)));
  assert.ok(refusEcritureEnPlus('relatif', H, id));
});
