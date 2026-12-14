/*
 * @id     staff.sequence.tests
 * @do     tester_serialisation
 * @role   test
 * @layer  test
 * @human  Staff : la file par clé garde l'ordre des trames d'une session et le verrou de démarrage empêche deux lancements simultanés.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FileParCle, UneSeuleEnVol } from './sequence';

const pause = (ms: number) => new Promise((r) => setTimeout(r, ms));

test('file par clé : ordre garanti pour une clé, même si la première tâche est la plus lente', async () => {
  const f = new FileParCle<number>();
  const ordre: string[] = [];
  const a = f.ajouter(1, async () => { await pause(30); ordre.push('1a'); });
  const b = f.ajouter(1, async () => { ordre.push('1b'); });
  const c = f.ajouter(2, async () => { ordre.push('2a'); });
  await Promise.all([a, b, c]);
  assert.deepEqual(ordre, ['2a', '1a', '1b'], 'la clé 2 avance en parallèle, la clé 1 reste dans l’ordre');
  await pause(1);
  assert.equal(f.taille, 0, 'files vidées');
});

test('file par clé : une erreur est signalée et ne bloque pas la suite', async () => {
  const erreurs: unknown[] = [];
  const f = new FileParCle<string>((e) => erreurs.push(e));
  const ordre: number[] = [];
  await Promise.all([
    f.ajouter('s', async () => { throw new Error('boum'); }),
    f.ajouter('s', async () => { ordre.push(2); }),
  ]);
  assert.deepEqual(ordre, [2]);
  assert.equal(erreurs.length, 1);
});

test('verrou de démarrage : deux appels simultanés = un seul lancement, puis libéré', async () => {
  const v = new UneSeuleEnVol<number, number>();
  let lancements = 0;
  const f = async () => { lancements++; await pause(20); return lancements; };
  const [x, y] = await Promise.all([v.executer(7, f), v.executer(7, f)]);
  assert.equal(lancements, 1);
  assert.equal(x, 1); assert.equal(y, 1);
  assert.equal(v.occupe(7), false);
  await v.executer(7, f);
  assert.equal(lancements, 2, 'nouvel appel après la fin : nouveau lancement');
  await assert.rejects(v.executer(8, async () => { throw new Error('ko'); }));
  assert.equal(v.occupe(8), false, 'libéré après un échec');
});
