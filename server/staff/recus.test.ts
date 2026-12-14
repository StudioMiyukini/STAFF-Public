/*
 * @id     staff.recus.tests
 * @do     tester_images_recues
 * @role   test
 * @layer  test
 * @human  Staff : tests des images envoyées aux sessions — signature, nom assaini, rangement dans recus/, refus, réduction sous 1568 px.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { signatureImage, assainirNom, enregistrerRecu, cheminRecu, imagePourModele } from './recus';

const sharp = createRequire(import.meta.url)('sharp');
const png = (l: number, h: number) => sharp({ create: { width: l, height: h, channels: 3, background: '#c08040' } }).png().toBuffer();

test('signatureImage : formats reconnus par les octets, pas par le nom', async () => {
  assert.equal(signatureImage(await png(4, 4)), 'png');
  assert.equal(signatureImage(await sharp(await png(4, 4)).jpeg().toBuffer()), 'jpg');
  assert.equal(signatureImage(await sharp(await png(4, 4)).webp().toBuffer()), 'webp');
  assert.equal(signatureImage(Buffer.from('GIF89a......')), 'gif');
  assert.equal(signatureImage(Buffer.from('\0\0\0\x18ftypheic\0\0\0\0', 'latin1')), 'heic');
  assert.equal(signatureImage(Buffer.from('<?php echo 1; ?>')), null);
});

test('assainirNom : sans chemin, sans accents, sans point de tête', () => {
  assert.equal(assainirNom('../../Capture d’écran 2026.PNG'), 'capture-d-ecran-2026');
  assert.equal(assainirNom('.env'), 'image');
  assert.equal(assainirNom(''), 'image');
});

test('enregistrerRecu / cheminRecu / imagePourModele', async () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'recus-'));
  try {
    const r = await enregistrerRecu(d, 'Grande Photo.png', await png(3000, 1000));
    assert.match(r.nom, /^\d{8}-\d{6}-grande-photo\.png$/);
    assert.ok(fs.existsSync(path.join(d, 'recus', r.nom)));
    await assert.rejects(enregistrerRecu(d, 'x.png', Buffer.from('pas une image du tout')), /pas une image/);
    await assert.rejects(enregistrerRecu(d, 'x.png', Buffer.alloc(0)), /vide/);
    assert.throws(() => cheminRecu(d, '../secret.png'), /invalide/);
    const { chemin, format } = cheminRecu(d, r.nom);
    const m = await imagePourModele(chemin, format);
    const meta = await sharp(Buffer.from(m.data, 'base64')).metadata();
    assert.equal(Math.max(meta.width, meta.height), 1568);
    assert.ok(fs.existsSync(m.chemin) && m.chemin !== chemin, 'copie réduite écrite, original gardé');
    const petite = await enregistrerRecu(d, 'petite.png', await png(200, 100));
    const p = cheminRecu(d, petite.nom);
    assert.equal((await imagePourModele(p.chemin, p.format)).chemin, p.chemin, 'petite image envoyée telle quelle');
  } finally { fs.rmSync(d, { recursive: true, force: true }); }
});
