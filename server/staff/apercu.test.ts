/*
 * @id     staff.apercu.tests
 * @do     tester_apercu
 * @role   test
 * @layer  test
 * @human  Staff : tests du serveur d'aperçu — racine, liens symboliques, secrets, fichiers cachés, types MIME, Markdown échappé, en-têtes, plages d'octets.
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';

const base = fs.mkdtempSync(path.join(os.tmpdir(), 'apercu-'));
const racine = path.join(base, 'staff');
const dehors = path.join(base, 'dehors');
process.env.STAFF_APERCU_DOSSIERS = path.join(base, 'dossiers.json');
const { creerServeurApercu, resoudre, typeDe, markdownVersHtml, lienApercu, noterDossierMontre, CSP_AGENT } = await import('./apercu');

let url = '';
const srv = creerServeurApercu(racine);
before(async () => {
  fs.mkdirSync(path.join(racine, 'eq/jeu/img'), { recursive: true });
  fs.mkdirSync(path.join(racine, 'eq/.cache'), { recursive: true });
  fs.mkdirSync(dehors, { recursive: true });
  fs.writeFileSync(path.join(racine, 'eq/jeu/index.html'), '<!doctype html><script src="jeu.js"></script>');
  fs.writeFileSync(path.join(racine, 'eq/jeu/jeu.js'), 'console.log(1)');
  fs.writeFileSync(path.join(racine, 'eq/jeu/img/p.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47]));
  fs.writeFileSync(path.join(racine, 'eq/notes.md'), '# Titre\n\n<script>alert(1)</script> **gras** [x](javascript:alert(1))');
  fs.writeFileSync(path.join(racine, 'eq/a.txt'), 'é bonjour');
  fs.writeFileSync(path.join(racine, 'eq/son.mp3'), Buffer.alloc(1000, 1));
  fs.writeFileSync(path.join(racine, 'eq/archive.zip'), 'zz');
  fs.writeFileSync(path.join(racine, 'eq/.env'), 'SECRET=1');
  fs.writeFileSync(path.join(racine, 'eq/cle.token'), 'x');
  fs.writeFileSync(path.join(racine, 'eq/.cache/x.txt'), 'x');
  fs.writeFileSync(path.join(dehors, 'secret.txt'), 'dehors');
  fs.symlinkSync(path.join(dehors, 'secret.txt'), path.join(racine, 'eq/lien-dehors.txt'));
  fs.symlinkSync(path.join(racine, 'eq/a.txt'), path.join(racine, 'eq/lien-dedans.txt'));
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  url = `http://127.0.0.1:${(srv.address() as AddressInfo).port}`;
});
after(() => { srv.close(); fs.rmSync(base, { recursive: true, force: true }); });

const get = (p: string, h: Record<string, string> = {}) => fetch(url + p, { headers: h, redirect: 'manual' });

test('resoudre : racine, traversée, caché, liens, secrets', () => {
  assert.equal(resoudre(racine, '/eq/a.txt').ok, true);
  assert.equal(resoudre(racine, '/../dehors/secret.txt').ok, false);
  assert.equal(resoudre(racine, '/eq/%2e%2e/%2e%2e/dehors/secret.txt').ok, false);
  assert.equal(resoudre(racine, '/eq/.env').ok, false);
  assert.equal(resoudre(racine, '/eq/.cache/x.txt').ok, false);
  assert.equal(resoudre(racine, '/eq/cle.token').ok, false);
  assert.equal(resoudre(racine, '/eq/lien-dehors.txt').ok, false);
  assert.equal(resoudre(racine, '/eq/lien-dedans.txt').ok, true);
  assert.equal(resoudre(racine, '/eq/a%00.txt').ok, false);
});

test('typeDe : html, markdown, texte, natifs, téléchargement', () => {
  assert.equal(typeDe('a.html').rendu, 'html');
  assert.equal(typeDe('a.md').rendu, 'markdown');
  assert.equal(typeDe('a.txt').mime, 'text/plain; charset=utf-8');
  assert.equal(typeDe('a.pdf').mime, 'application/pdf');
  assert.equal(typeDe('a.mp4').mime, 'video/mp4');
  assert.equal(typeDe('a.js').mime, 'text/javascript; charset=utf-8');
  assert.equal(typeDe('a.zip').rendu, 'telechargement');
});

test('markdownVersHtml : HTML brut échappé, liens javascript: neutralisés', () => {
  const h = markdownVersHtml('# T\n<script>alert(1)</script> **g** [x](javascript:alert(1)) [y](https://a.b/c) `<b>`');
  assert.ok(!h.includes('<script>'));
  assert.ok(h.includes('&lt;script&gt;'));
  assert.ok(h.includes('<strong>g</strong>'));
  assert.ok(!/href="javascript/i.test(h));
  assert.ok(h.includes('href="https://a.b/c"'));
  assert.ok(h.includes('<code>&lt;b&gt;</code>'));
});

test('lienApercu : seulement sous /opt/staff/espace, segments encodés', () => {
  assert.equal(lienApercu('/opt/staff/espace/rep studio/a.html', 'h'), 'http://h:3532/rep%20studio/a.html');
  assert.equal(lienApercu('/opt/staff/.secrets/x', 'h'), null);
});

test('serveur : HTML d’agent avec CSP, ressources au bon type, en-têtes', async () => {
  const r = await get('/eq/jeu/index.html');
  assert.equal(r.status, 200);
  assert.equal(r.headers.get('content-type'), 'text/html; charset=utf-8');
  assert.equal(r.headers.get('content-security-policy'), CSP_AGENT);
  assert.equal(r.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(r.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(r.headers.get('set-cookie'), null);
  const js = await get('/eq/jeu/jeu.js', { 'sec-fetch-dest': 'script' });
  assert.equal(js.headers.get('content-type'), 'text/javascript; charset=utf-8');
  assert.equal((await get('/eq/jeu/img/p.png')).headers.get('content-type'), 'image/png');
});

test('serveur : refus (caché, secret, lien sortant), 404, méthode', async () => {
  assert.equal((await get('/eq/.env')).status, 403);
  assert.equal((await get('/eq/cle.token')).status, 403);
  assert.equal((await get('/eq/.cache/x.txt')).status, 403);
  assert.equal((await get('/eq/lien-dehors.txt')).status, 403);
  assert.equal((await get('/eq/absent.txt')).status, 404);
  assert.equal((await fetch(url + '/eq/a.txt', { method: 'POST' })).status, 405);
});

test('serveur : Markdown rendu + source, texte lisible, téléchargement, plage d’octets', async () => {
  const md = await (await get('/eq/notes.md')).text();
  assert.ok(md.includes('<h1>Titre</h1>') && md.includes('&lt;script&gt;') && md.includes('href="?brut"'));
  const src = await get('/eq/notes.md?brut');
  assert.equal(src.headers.get('content-type'), 'text/plain; charset=utf-8');
  const txt = await get('/eq/a.txt', { 'sec-fetch-dest': 'document' });
  assert.ok((await txt.text()).includes('<pre>é bonjour</pre>'));
  assert.equal((await get('/eq/a.txt')).headers.get('content-type'), 'text/plain; charset=utf-8');
  assert.match(String((await get('/eq/archive.zip')).headers.get('content-disposition')), /^attachment/);
  const p = await get('/eq/son.mp3', { range: 'bytes=0-99' });
  assert.equal(p.status, 206);
  assert.equal(p.headers.get('content-range'), 'bytes 0-99/1000');
  assert.equal((await p.arrayBuffer()).byteLength, 100);
});

test('serveur : dossier listé seulement s’il a été montré ; index.html sinon', async () => {
  assert.equal((await get('/eq/')).status, 404);
  assert.equal((await get('/eq/jeu/')).headers.get('location'), '/eq/jeu/index.html');
  noterDossierMontre(fs.realpathSync(path.join(racine, 'eq')));
  const l = await (await get('/eq/')).text();
  assert.ok(l.includes('a.txt') && !l.includes('.env') && !l.includes('cle.token') && !l.includes('.cache'));
});
