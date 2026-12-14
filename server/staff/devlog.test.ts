/*
 * @id     staff.devlog.test
 * @do     tester_devlog_public
 * @role   test
 * @layer  test
 * @human  Tests du devlog public : HTML brut échappé, liens javascript: neutralisés, fichier absent, lien symbolique et fichier trop gros refusés.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { lireDevlog, pageDevlog, TAILLE_MAX_DEVLOG } from './devlog';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'devlog-'));

test('pageDevlog : Markdown rendu, HTML brut échappé, javascript: neutralisé', () => {
  const h = pageDevlog('## ven 4/12 · 10:00 — Point\n<script>alert(1)</script> **ok** [x](javascript:alert(1))');
  assert.match(h, /<h2>ven 4\/12 · 10:00 — Point<\/h2>/);
  assert.doesNotMatch(h, /<script>alert/);
  assert.doesNotMatch(h, /href="javascript:/);
  assert.match(h, /<strong>ok<\/strong>/);
  assert.doesNotMatch(h, /<script/);
});

test('pageDevlog : message d’attente si vide', () => {
  assert.match(pageDevlog(null), /commence le vendredi 4 décembre/);
  assert.match(pageDevlog('   \n'), /commence le vendredi 4 décembre/);
});

test('lireDevlog : fichier ordinaire lu ; absent, lien et trop gros refusés', () => {
  const f = path.join(tmp, 'devlog.md');
  fs.writeFileSync(f, '# Bonjour');
  assert.equal(lireDevlog(f), '# Bonjour');
  assert.equal(lireDevlog(path.join(tmp, 'absent.md')), null);
  const lien = path.join(tmp, 'lien.md');
  fs.symlinkSync(f, lien);
  assert.equal(lireDevlog(lien), null);
  const gros = path.join(tmp, 'gros.md');
  fs.writeFileSync(gros, 'x'.repeat(TAILLE_MAX_DEVLOG + 1));
  assert.equal(lireDevlog(gros), null);
});
