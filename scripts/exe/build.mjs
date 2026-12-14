/*
 * @id     cmscore.exe_build
 * @do     construire_executable_autonome
 * @role   outil
 * @layer  outil
 * @human  Chaîne de construction de l'exécutable autonome : build du front, bundle amorce+serveur (esbuild), empaquetage du front, blob SEA et injection dans un node.exe pour produire dist-exe/cms-core.exe.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const OUT = path.join(ROOT, 'build-exe');
const DIST_EXE = path.join(ROOT, 'dist-exe');
const FUSE = 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2';
// Nom et marque de l'exe = ceux du projet (manifeste) : le noyau produit
// cms-core.exe, un site dérivé produit <clef>.exe avec son propre libellé.
const MANIFEST = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'cms-core.config.json'), 'utf8')); } catch { return {}; } })();
const APP_KEY = MANIFEST.identity?.key || 'cms-core';
const APP_NAME = MANIFEST.identity?.name || 'CMS-CORE';
const log = (m) => console.log('» ' + m);
const node = (args) => execFileSync(process.execPath, args, { cwd: ROOT, stdio: 'inherit' });
const CERT_SUBJECT = 'CN=l’opérateur CMS-CORE';

/** Exécute une commande PowerShell et renvoie sa sortie (chaîne). */
function ps(cmd) {
  return execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', cmd], { cwd: ROOT }).toString().trim();
}
/** Localise signtool.exe (Windows SDK), ou renvoie null. */
function findSigntool() {
  if (process.platform !== 'win32' || process.env.CMS_NO_SIGN === '1') return null;
  if (process.env.SIGNTOOL && fs.existsSync(process.env.SIGNTOOL)) return process.env.SIGNTOOL;
  // Recherche via fs (robuste) : Windows Kits 10\bin\<version>\x64\signtool.exe.
  const bases = ['C:\\Program Files (x86)\\Windows Kits\\10\\bin', 'C:\\Program Files\\Windows Kits\\10\\bin'];
  const found = [];
  for (const base of bases) {
    let subs; try { subs = fs.readdirSync(base); } catch { continue; }
    for (const s of subs) {
      const p = path.join(base, s, 'x64', 'signtool.exe');
      if (fs.existsSync(p)) found.push(p);
    }
  }
  return found.sort().reverse()[0] || null; // version la plus récente
}
/** Récupère (ou crée) le certificat auto-signé de signature de code ; renvoie l'empreinte. */
function ensureCert() {
  return ps(`$c=Get-ChildItem Cert:\\CurrentUser\\My | Where-Object { $_.Subject -eq '${CERT_SUBJECT}' } | Select-Object -First 1; if(-not $c){ $c=New-SelfSignedCertificate -Type CodeSigningCert -Subject '${CERT_SUBJECT}' -CertStoreLocation Cert:\\CurrentUser\\My -KeyUsage DigitalSignature -KeyExportPolicy Exportable -NotAfter (Get-Date).AddYears(5) }; $c.Thumbprint`);
}

fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(DIST_EXE, { recursive: true });

// 1. Front (Vite) — réutilise dist/client s'il est déjà à jour ; sinon décommenter.
log('Build du front (vite build)…');
node([path.join(ROOT, 'node_modules', 'vite', 'bin', 'vite.js'), 'build']);

// 2. Bundle amorce + serveur en un seul CJS (le serveur est inliné via import() dynamique).
//    Alias pdfkit -> sa variante « standalone » : elle embarque les métriques de
//    police (.afm) en dur, alors que la version normale les lit sur disque via
//    __dirname (introuvable une fois empaqueté). Corrige la génération de PDF.
log('Bundle amorce + serveur (esbuild)…');
const pdfkitStandalone = path.join(ROOT, 'node_modules', 'pdfkit', 'js', 'pdfkit.standalone.js');
node([
  path.join(ROOT, 'node_modules', 'esbuild', 'bin', 'esbuild'),
  'scripts/exe/bootstrap.mjs', '--bundle', '--platform=node', '--target=node22', '--format=cjs',
  `--outfile=${path.join('build-exe', 'exe-main.cjs')}`,
  `--alias:pdfkit=${pdfkitStandalone}`,
  '--external:pg-native', '--external:better-sqlite3', '--external:pg-cloudflare', '--external:cardinal', '--external:cpu-features',
  '--log-level=error',
]);

// 3. Empaquetage du front : {chemin: base64} gzippé → asset SEA « client ».
log('Empaquetage du front…');
const distClient = path.join(ROOT, 'dist', 'client');
if (!fs.existsSync(path.join(distClient, 'index.html'))) throw new Error('dist/client introuvable — le build du front a échoué.');
const files = {};
(function walk(dir, base) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) walk(path.join(dir, e.name), rel);
    else files[rel] = fs.readFileSync(path.join(dir, e.name)).toString('base64');
  }
})(distClient, '');
fs.writeFileSync(path.join(OUT, 'client.pack'), zlib.gzipSync(Buffer.from(JSON.stringify(files))));
log(`  ${Object.keys(files).length} fichiers front empaquetés.`);

// 4. Config SEA + blob de préparation.
log('Génération du blob SEA…');
fs.writeFileSync(path.join(OUT, 'sea-config.json'), JSON.stringify({
  main: 'build-exe/exe-main.cjs', output: 'build-exe/sea.blob',
  assets: { client: 'build-exe/client.pack' }, disableExperimentalSEAWarning: true,
}, null, 2));
node(['--experimental-sea-config', 'build-exe/sea-config.json']);

// 5. Copie de node.exe, (strip signature) icône + métadonnées (rcedit), blob (postject), signature.
log('Copie du runtime Node…');
const exePath = path.join(DIST_EXE, `${APP_KEY}.exe`);
const cerPath = path.join(DIST_EXE, `${APP_KEY}-publisher.cer`);
fs.copyFileSync(process.execPath, exePath);

// Retrait de la signature Microsoft de node.exe : indispensable pour pouvoir
// re-signer après postject (sinon le PE est jugé « format invalide »). Sans
// signtool, on continue sans signer.
const signtool = findSigntool();
if (signtool) { log('Retrait de la signature Microsoft (strip)…'); execFileSync(signtool, ['remove', '/s', exePath], { stdio: 'ignore' }); }

const iconPath = path.join(ROOT, 'scripts', 'exe', 'icon.ico');
if (!fs.existsSync(iconPath)) node([path.join(ROOT, 'scripts', 'exe', 'make-icon.mjs')]);
const version = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version || '1.0.0';
log('Icône + métadonnées (rcedit)…');
const { rcedit } = await import('rcedit');
await rcedit(exePath, {
  icon: iconPath,
  'file-version': version,
  'product-version': version,
  'version-string': {
    ProductName: APP_NAME,
    FileDescription: `${APP_NAME} — serveur CMS autonome`,
    CompanyName: 'l’opérateur',
    OriginalFilename: `${APP_KEY}.exe`,
    LegalCopyright: '© l’opérateur',
  },
});

log('Injection du blob (postject)…');
node([
  path.join(ROOT, 'node_modules', 'postject', 'dist', 'cli.js'),
  exePath, 'NODE_SEA_BLOB', 'build-exe/sea.blob', '--sentinel-fuse', FUSE,
]);

// 5b. Signature de code auto-signée (gratuite). Sur les postes où le certificat
//     public (cms-core-publisher.cer) est installé en « éditeur/racine de
//     confiance », Windows ne montre plus « éditeur inconnu ».
let signed = false;
if (signtool) {
  try {
    log('Signature de code (auto-signée)…');
    const thumb = ensureCert();
    const args = [signtool, ['sign', '/sha1', thumb, '/fd', 'SHA256', '/tr', 'http://timestamp.digicert.com', '/td', 'SHA256', exePath]];
    try { execFileSync(args[0], args[1], { stdio: 'ignore' }); }
    catch { execFileSync(signtool, ['sign', '/sha1', thumb, '/fd', 'SHA256', exePath], { stdio: 'ignore' }); } // sans horodatage si hors-ligne
    ps(`$c=Get-ChildItem Cert:\\CurrentUser\\My\\${thumb}; Export-Certificate -Cert $c -FilePath '${cerPath}' | Out-Null`);
    signed = true;
  } catch (e) { log('Signature ignorée : ' + (e?.message || e)); }
} else {
  log('signtool introuvable (Windows SDK) — exe non signé.');
}

// 6. LISEZ-MOI dans le paquet.
fs.writeFileSync(path.join(DIST_EXE, 'LISEZ-MOI.txt'), README());
const mb = (fs.statSync(exePath).size / 1e6).toFixed(1);
log(`Terminé : dist-exe/${APP_KEY}.exe (${mb} Mo${signed ? ', signé (auto-signé)' : ', non signé'}). Double-cliquez, puis ouvrez http://localhost:3470`);
if (signed) log(`Certificat public : dist-exe/${APP_KEY}-publisher.cer — à installer en « éditeur de confiance » sur les postes cibles.`);

function README() {
  return [
    `${APP_NAME} — exécutable autonome`,
    '================================',
    '',
    'Prêt à l\'emploi : aucune installation de Node ni de npm requise.',
    'Au premier lancement, l\'exe télécharge et installe automatiquement une',
    'copie privée de PostgreSQL (portable, ~315 Mo) dans ce dossier, crée la',
    'base, extrait le front, puis démarre le CMS.',
    '',
    'UTILISATION',
    `  1. Placez ${APP_KEY}.exe dans un dossier où il peut écrire (ex. Documents).`,
    '  2. Double-cliquez (le premier lancement peut prendre 1 à 2 min :',
    '     téléchargement de PostgreSQL). Une fenêtre console s\'ouvre.',
    '  3. Ouvrez http://localhost:3470  — administration : /admin',
    '     Identifiants par défaut : admin / changeme  (à changer au 1er login).',
    '  4. Pour arrêter : fermez la fenêtre console (PostgreSQL est arrêté proprement).',
    '',
    'FICHIERS CRÉÉS À CÔTÉ DE L\'EXE',
    '  pgsql/      binaires PostgreSQL (portables)',
    '  pgdata/     données de la base (À SAUVEGARDER)',
    '  dist/client front web extrait',
    '  uploads/    fichiers téléversés (À SAUVEGARDER)',
    '  .session-secret  secret de session (gardez-le privé)',
    '',
    'RÉGLAGES (variables d\'environnement, optionnelles)',
    '  PORT=3470              port du site',
    '  CMS_PG_PORT=55432      port de la base gérée',
    '  CMS_ADMIN_PASSWORD=... mot de passe admin initial',
    '  PASSWORD_PEPPER=...    poivre global des mots de passe (défense en profondeur)',
    '  CMS_PG_URL=...         source des binaires PostgreSQL (réseau restreint)',
    '',
    'Si un PostgreSQL écoute déjà sur CMS_PG_PORT, il est réutilisé tel quel.',
    '',
    'SIGNATURE (éviter l\'avertissement « éditeur inconnu »)',
    '  L\'exe est signé avec un certificat auto-signé (gratuit). Pour que Windows',
    '  le reconnaisse sur un poste, installez-y le certificat public UNE fois :',
    `    - double-cliquez ${APP_KEY}-publisher.cer  ->  Installer le certificat`,
    '    - Ordinateur local  ->  « Autorités de certification racines de confiance »',
    '  (droits administrateur requis). Sans cela, l\'exe fonctionne quand même,',
    '  mais SmartScreen affichera un avertissement au 1er lancement (Informations',
    '  complémentaires -> Exécuter quand même). Un certificat auto-signé ne',
    '  supprime PAS l\'avertissement sur des machines tierces non préparées.',
  ].join('\r\n');
}
