/*
 * @id     cmscore.lib_archive.tests
 * @do     tester_archive
 * @role   test
 * @layer  test
 * @human  Tests unitaires du module « archive ».
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { packArchive, unpackArchive } from './archive';

// L'archive tar.gz est ecrite a la main (pas de dependance externe) : ces tests
// verrouillent le format, car une regression y rendrait les sauvegardes illisibles.

test('aller-retour : le contenu est restitue a l identique', async () => {
  const entries = [
    { name: 'data.json', data: Buffer.from('{"format":"cms-master/1"}', 'utf8') },
    { name: 'uploads/photo.bin', data: Buffer.from([0, 1, 2, 255, 254, 0]) },
  ];
  const back = await unpackArchive(await packArchive(entries));
  assert.equal(back.length, 2);
  assert.equal(back[0].name, 'data.json');
  assert.equal(back[0].data.toString('utf8'), '{"format":"cms-master/1"}');
  assert.deepEqual([...back[1].data], [0, 1, 2, 255, 254, 0]);
});

test('les contenus non multiples de 512 octets sont correctement calages', async () => {
  // Le tar remplit chaque bloc a 512 octets : les tailles limites sont le piege classique.
  for (const size of [0, 1, 511, 512, 513, 1024, 4097]) {
    const data = Buffer.alloc(size, 0x41);
    const back = await unpackArchive(await packArchive([{ name: `f-${size}`, data }]));
    assert.equal(back.length, 1, `taille ${size}`);
    assert.equal(back[0].data.length, size, `taille ${size}`);
    assert.ok(back[0].data.equals(data), `contenu ${size}`);
  }
});

test('les caracteres accentues des noms de fichiers survivent', async () => {
  const back = await unpackArchive(await packArchive([{ name: 'uploads/été-2026.txt', data: Buffer.from('ok') }]));
  assert.equal(back[0].name, 'uploads/été-2026.txt');
});

test('une archive vide se relit sans erreur', async () => {
  assert.deepEqual(await unpackArchive(await packArchive([])), []);
});

test('l archive est bien compressee (en-tete gzip)', async () => {
  const archive = await packArchive([{ name: 'a', data: Buffer.alloc(10_000, 0x42) }]);
  assert.equal(archive[0], 0x1f);
  assert.equal(archive[1], 0x8b);
  assert.ok(archive.length < 1000, 'un contenu repetitif doit se compresser');
});

test('de nombreuses entrees sont toutes restituees', async () => {
  const entries = Array.from({ length: 50 }, (_, i) => ({ name: `uploads/f${i}.txt`, data: Buffer.from(`contenu ${i}`) }));
  const back = await unpackArchive(await packArchive(entries));
  assert.equal(back.length, 50);
  assert.equal(back[49].data.toString(), 'contenu 49');
});
