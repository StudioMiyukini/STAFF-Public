/*
 * @id     staff.pieces.tests
 * @do     tester_pieces_jointes
 * @role   test
 * @layer  test
 * @human  Staff : pièces jointes — chemin limité au dossier de la session, secrets refusés, taille, captures sans adresse interne.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { ipInterne, typePiece, controlerSource, cibleCapture, cheminsReseau, TAILLE_MAX } from './pieces';

test('ipInterne : boucle, privées, lien local refusées ; publiques permises', () => {
  for (const ip of ['127.0.0.1', '127.8.8.8', '10.0.0.5', '172.20.1.1', '172.31.255.1', '192.168.1.10', '169.254.169.254', '100.64.12.34', '100.64.0.1', '0.0.0.0', '::', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:a9fe:a9fe', '[::1]', 'pas-une-ip', '198.18.0.1', '198.19.255.1', '224.0.0.1', '239.1.1.1', '64:ff9b::7f00:1', 'ff02::1', '255.255.255.255']) assert.equal(ipInterne(ip), true, ip);
  for (const ip of ['1.1.1.1', '93.184.216.34', '2606:4700::1111']) assert.equal(ipInterne(ip), false, ip);
});

test('typePiece : images en ligne (jamais le SVG), textes en visionneuse, le reste en téléchargement', () => {
  assert.equal(typePiece('a.png'), 'image'); assert.equal(typePiece('a.AVIF'), 'image');
  assert.equal(typePiece('a.svg'), 'texte'); assert.equal(typePiece('AUDIT.md'), 'texte'); assert.equal(typePiece('x.html'), 'texte');
  assert.equal(typePiece('a.zip'), 'fichier');
});

test('controlerSource : dossier de la session seulement, liens sortants et secrets refusés, taille', () => {
  const d = fs.mkdtempSync('/tmp/staff-pieces-');
  fs.writeFileSync(`${d}/ok.md`, '# ok');
  fs.symlinkSync('/etc/hostname', `${d}/lien.txt`);
  fs.writeFileSync(`${d}/.env`, 'X=1');
  assert.equal(controlerSource(d, 'ok.md').taille, 4);
  assert.throws(() => controlerSource(d, '/etc/hostname'), /hors de ton dossier/);
  assert.throws(() => controlerSource(d, 'lien.txt'), /hors de ton dossier/);
  assert.throws(() => controlerSource(d, '../../etc/passwd'), /hors de ton dossier|introuvable/);
  assert.throws(() => controlerSource(d, '.env'), /secret/);
  fs.writeFileSync(`${d}/gros.bin`, ''); fs.truncateSync(`${d}/gros.bin`, TAILLE_MAX + 1); // fichier creux
  assert.throws(() => controlerSource(d, 'gros.bin'), /trop gros/);
  fs.rmSync(d, { recursive: true, force: true });
});

test('cibleCapture : seulement les pages HTML du dossier et https://app.example.org', async () => {
  for (const u of ['https://example.org/', 'http://app.example.org/', 'https://app.example.org:8443/', 'https://user@app.example.org/', 'http://127.0.0.1:3531/', 'http://localhost:3530/admin', 'ftp://app.example.org/', 'https://app.example.org.evil.com/']) {
    await assert.rejects(cibleCapture(u, '/tmp'), /capturables|invalide/, u);
  }
  assert.equal(await cibleCapture('https://app.example.org/index.html', '/tmp'), 'https://app.example.org/index.html');
  const d = fs.mkdtempSync('/tmp/staff-cap-');
  fs.writeFileSync(`${d}/jeu.html`, '<h1>ok</h1>');
  assert.match(await cibleCapture('jeu.html', d), /^file:\/\/.*jeu\.html$/);
  await assert.rejects(cibleCapture('file:///etc/hostname', d), /hors de ton dossier|introuvable/);
  fs.rmSync(d, { recursive: true, force: true });
});

test('capturer : une page locale ne joint ni un service local, ni le tailnet, ni un WebSocket', { skip: process.env.STAFF_TEST_CAPTURE ? false : 'Chrome requis (STAFF_TEST_CAPTURE=1)' }, async () => {
  const http = await import('node:http');
  let touches = 0;
  const srv = http.createServer((_q, r) => { touches++; r.end('x'); });
  srv.on('upgrade', (_q, sock) => { touches++; sock.destroy(); });
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  const port = (srv.address() as any).port;
  const { capturer } = await import('./pieces');
  const d = fs.mkdtempSync('/tmp/staff-cap-');
  fs.writeFileSync(`${d}/piege.html`, `<!doctype html><title>t</title><body><img src="http://127.0.0.1:${port}/img"><img src="http://100.64.12.34/"><img src="http://localhost:${port}/b"><script>
    try { new WebSocket('ws://127.0.0.1:${port}/ws'); } catch (e) {}
    fetch('http://127.0.0.1:${port}/f').catch(() => {});</script></body>`);
  const f = await capturer('file://' + d + '/piege.html', false, d);
  assert.ok(fs.existsSync(f));
  await new Promise((ok) => setTimeout(ok, 300));
  assert.equal(touches, 0, 'aucune requête ne doit atteindre le service local');
  srv.close();
  fs.rmSync(d, { recursive: true, force: true });
});

test('cheminsReseau : partages Samba app et srv, nom et IP Tailscale', () => {
  const c = cheminsReseau('/opt/staff/espace/rep-studio/demo/AUDIT.md')!;
  assert.equal(c.smb, 'smb://serveur/app/espace/rep-studio/demo/AUDIT.md');
  assert.equal(c.windows, '\\\\serveur\\app\\espace\\rep-studio\\demo\\AUDIT.md');
  assert.equal(c.smb_ip, 'smb://100.64.12.34/app/espace/rep-studio/demo/AUDIT.md');
  assert.equal(cheminsReseau('/srv/data/x.png')!.smb, 'smb://serveur/srv/data/x.png');
  assert.equal(cheminsReseau('/opt/staff/a b.md')!.smb, 'smb://serveur/app/a%20b.md');
  assert.equal(cheminsReseau('/tmp/x'), null);
});
