/*
 * @id     cmscore.lib_cache.tests
 * @do     tester_cache
 * @role   test
 * @layer  test
 * @human  Tests unitaires du module « cache ».
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { publicCache, clearPublicCache, cacheBustOnWrite, cacheStats, type CacheConfig } from './cache.ts';

function makeRes() {
  const headers: Record<string, string> = {};
  const res: any = {
    statusCode: 200,
    sent: undefined as unknown,
    ended: false,
    finishCbs: [] as Array<() => void>,
    setHeader(k: string, v: string) { headers[k.toLowerCase()] = String(v); },
    getHeader(k: string) { return headers[k.toLowerCase()]; },
    headers,
    status(code: number) { res.statusCode = code; return res; },
    type(t: string) { headers['content-type'] = t; return res; },
    send(body: unknown) { res.sent = body; return res; },
    end() { res.ended = true; return res; },
    on(ev: string, cb: () => void) { if (ev === 'finish') res.finishCbs.push(cb); return res; },
  };
  return res;
}
const makeReq = (url: string, ifNoneMatch?: string) =>
  ({ method: 'GET', originalUrl: url, headers: ifNoneMatch ? { 'if-none-match': ifNoneMatch } : {} } as any);

const cfg: CacheConfig = { enabled: true, ttlMs: 1000 };

test('cache : MISS puis HIT sur la même URL', () => {
  clearPublicCache();
  const mw = publicCache(() => cfg);

  // 1er appel : MISS, le handler répond, on mémorise.
  const res1 = makeRes();
  let nextCalled = false;
  mw(makeReq('/api/public/pages/accueil'), res1, () => {
    nextCalled = true;
    res1.statusCode = 200;
    res1.setHeader('Content-Type', 'application/json');
    res1.send('{"ok":true}');
  });
  assert.equal(nextCalled, true);
  assert.equal(res1.getHeader('x-cache'), 'MISS');
  assert.equal(res1.sent, '{"ok":true}');

  // 2e appel : HIT, servi sans next().
  const res2 = makeRes();
  let next2 = false;
  mw(makeReq('/api/public/pages/accueil'), res2, () => { next2 = true; });
  assert.equal(next2, false, 'le handler ne doit pas être rappelé');
  assert.equal(res2.getHeader('x-cache'), 'HIT');
  assert.equal(res2.sent, '{"ok":true}');
  assert.ok(res2.getHeader('etag'), 'un ETag est posé');
});

test('cache : 304 quand If-None-Match correspond', () => {
  clearPublicCache();
  const mw = publicCache(() => cfg);
  const res1 = makeRes();
  mw(makeReq('/api/public/menus'), res1, () => {
    res1.setHeader('Content-Type', 'application/json');
    res1.send('[1,2,3]');
  });
  const etag = res1.getHeader('etag');
  assert.ok(etag);

  const res2 = makeRes();
  mw(makeReq('/api/public/menus', etag), res2, () => { throw new Error('ne doit pas être appelé'); });
  assert.equal(res2.statusCode, 304);
  assert.equal(res2.ended, true);
});

test('cache : désactivé → toujours next(), aucune mémorisation', () => {
  clearPublicCache();
  const mw = publicCache(() => ({ enabled: false, ttlMs: 1000 }));
  for (let i = 0; i < 2; i++) {
    const res = makeRes();
    let called = false;
    mw(makeReq('/api/public/theme'), res, () => { called = true; res.send('{}'); });
    assert.equal(called, true);
  }
  assert.equal(cacheStats({ enabled: false, ttlMs: 1000 }).entries, 0);
});

test('cache : ne mémorise pas les réponses non-200', () => {
  clearPublicCache();
  const mw = publicCache(() => cfg);
  const res = makeRes();
  mw(makeReq('/api/public/pages/inconnue'), res, () => {
    res.statusCode = 404;
    res.send('{"error":"x"}');
  });
  const res2 = makeRes();
  let called = false;
  mw(makeReq('/api/public/pages/inconnue'), res2, () => { called = true; });
  assert.equal(called, true, '404 non mis en cache → handler rappelé');
});

test('clearPublicCache vide les entrées', () => {
  clearPublicCache();
  const mw = publicCache(() => cfg);
  const res = makeRes();
  mw(makeReq('/api/public/x'), res, () => { res.send('data'); });
  assert.equal(cacheStats(cfg).entries, 1);
  clearPublicCache();
  assert.equal(cacheStats(cfg).entries, 0);
});

// ── cacheBustOnWrite — le middleware est monté SOUS un préfixe ────────────────
//
// Ces tests manquaient, et c'est ce qui a laissé passer le défaut : le
// middleware est monté par `app.use('/api', …)`, donc Express retire « /api »
// de `req.path`. La condition portait sur `req.path` et n'était jamais vraie :
// le cache public n'était jamais vidé, sur aucun projet dérivé du socle.

/** Une requête telle qu'Express la présente SOUS un montage `/api`. */
const reqMontee = (method: string, cheminApresPrefixe: string) => ({
  method,
  // Express retire le préfixe de montage ici…
  path: cheminApresPrefixe,
  url: cheminApresPrefixe,
  // …mais le conserve ici. C'est ce chemin-là qui décrit la vraie requête.
  originalUrl: `/api${cheminApresPrefixe}`,
  headers: {},
} as any);

function finir(res: any, code = 200) {
  res.statusCode = code;
  for (const cb of res.finishCbs) cb();
}

test('cacheBustOnWrite vide le cache après une écriture admin, même monté sous /api', () => {
  clearPublicCache();
  const lecture = publicCache(() => cfg);
  const res = makeRes();
  lecture(makeReq('/api/public/pages'), res, () => { res.send('data'); });
  assert.equal(cacheStats(cfg).entries, 1);

  const bust = cacheBustOnWrite();
  const resEcriture = makeRes();
  bust(reqMontee('POST', '/admin/pages'), resEcriture, () => {});
  finir(resEcriture);

  assert.equal(cacheStats(cfg).entries, 0, 'une écriture admin doit vider le cache public');
});

test('cacheBustOnWrite vide aussi pour une route admin imbriquée', () => {
  clearPublicCache();
  const lecture = publicCache(() => cfg);
  const res = makeRes();
  lecture(makeReq('/api/public/x'), res, () => { res.send('data'); });

  const bust = cacheBustOnWrite();
  const resEcriture = makeRes();
  bust(reqMontee('POST', '/admin/forum/categories/3'), resEcriture, () => {});
  finir(resEcriture);

  assert.equal(cacheStats(cfg).entries, 0);
});

test('cacheBustOnWrite ne vide pas sur une lecture', () => {
  clearPublicCache();
  const lecture = publicCache(() => cfg);
  const res = makeRes();
  lecture(makeReq('/api/public/y'), res, () => { res.send('data'); });

  const bust = cacheBustOnWrite();
  const resLecture = makeRes();
  bust(reqMontee('GET', '/admin/pages'), resLecture, () => {});
  finir(resLecture);

  assert.equal(cacheStats(cfg).entries, 1, 'une lecture ne périme rien');
});

test('cacheBustOnWrite ne vide pas si l’écriture a échoué', () => {
  clearPublicCache();
  const lecture = publicCache(() => cfg);
  const res = makeRes();
  lecture(makeReq('/api/public/z'), res, () => { res.send('data'); });

  const bust = cacheBustOnWrite();
  const resEchec = makeRes();
  bust(reqMontee('POST', '/admin/pages'), resEchec, () => {});
  finir(resEchec, 422);

  assert.equal(cacheStats(cfg).entries, 1, 'une écriture refusée n’a rien changé à publier');
});

test('cacheBustOnWrite laisse le cache tranquille pour les notes internes', () => {
  clearPublicCache();
  const lecture = publicCache(() => cfg);
  const res = makeRes();
  lecture(makeReq('/api/public/n'), res, () => { res.send('data'); });

  const bust = cacheBustOnWrite();
  const resNote = makeRes();
  bust(reqMontee('PUT', '/admin/notes/12'), resNote, () => {});
  finir(resNote);

  assert.equal(cacheStats(cfg).entries, 1, 'les notes ne changent rien au rendu public');
});

test('cacheBustOnWrite ignore une écriture publique', () => {
  clearPublicCache();
  const lecture = publicCache(() => cfg);
  const res = makeRes();
  lecture(makeReq('/api/public/p'), res, () => { res.send('data'); });

  const bust = cacheBustOnWrite();
  const resPublique = makeRes();
  bust(reqMontee('POST', '/public/projet-b/candidatures'), resPublique, () => {});
  finir(resPublique);

  assert.equal(cacheStats(cfg).entries, 1);
});
