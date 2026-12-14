/*
 * @id     cmscore.exe_make_icon
 * @do     generer_icone_exe
 * @role   outil
 * @layer  outil
 * @human  Génère l'icône de l'exécutable (scripts/exe/icon.ico) à partir de l'accent de marque : tuile arrondie dégradée + lignes de contenu, encodée en PNG puis empaquetée en ICO multi-tailles, sans dépendance externe.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

// Accent de marque (depuis le manifeste si présent).
let accentHex = '#2271b1';
try { accentHex = JSON.parse(fs.readFileSync(path.join(ROOT, 'cms-core.config.json'), 'utf8')).branding?.accent || accentHex; } catch { /* défaut */ }
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const accent = hex(accentHex.replace('#', '').padStart(6, '0').replace(/^/, '#'));
const darker = accent.map((c) => Math.round(c * 0.72));

// ── Encodeur PNG minimal (RGBA, sans dépendance) ─────────────────────────────
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(buf) { let c = 0xffffffff; for (let i = 0; i < buf.length; i++) c = CRC[(c ^ buf[i]) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const t = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([t, data])));
  return Buffer.concat([len, t, data, crc]);
}
function png(S, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc((S * 4 + 1) * S);
  for (let y = 0; y < S; y++) rgba.copy(raw, y * (S * 4 + 1) + 1, y * S * 4, (y + 1) * S * 4);
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

// ── Dessin d'une tuile à la taille S ─────────────────────────────────────────
function draw(S) {
  const buf = Buffer.alloc(S * S * 4);
  const m = Math.max(1, Math.round(S * 0.03));
  const r = Math.round(S * 0.23);
  const x0 = m, y0 = m, x1 = S - 1 - m, y1 = S - 1 - m;
  const cov = (x, y) => {
    if (x < x0 || x > x1 || y < y0 || y > y1) return 0;
    const cx = x < x0 + r ? x0 + r : x > x1 - r ? x1 - r : x;
    const cy = y < y0 + r ? y0 + r : y > y1 - r ? y1 - r : y;
    const d = Math.hypot(x - cx, y - cy);
    return Math.max(0, Math.min(1, r - d + 0.5));
  };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const a = cov(x, y); if (a <= 0) continue;
    const t = y / S;
    const i = (y * S + x) * 4;
    buf[i] = Math.round(accent[0] * (1 - t) + darker[0] * t);
    buf[i + 1] = Math.round(accent[1] * (1 - t) + darker[1] * t);
    buf[i + 2] = Math.round(accent[2] * (1 - t) + darker[2] * t);
    buf[i + 3] = Math.round(255 * a);
  }
  // Trois lignes de contenu (blanches, coins adoucis) — évoque une page / du contenu.
  const barH = Math.max(2, Math.round(S * 0.09));
  const gap = Math.round(S * 0.085);
  const bx = Math.round(S * 0.27);
  const widths = [0.46, 0.36, 0.26].map((w) => Math.round(S * w));
  let by = Math.round(S * 0.32);
  for (const w of widths) {
    const rad = Math.min(barH / 2, w / 2);
    for (let y = by; y < by + barH; y++) for (let x = bx; x < bx + w; x++) {
      if (x < 0 || x >= S || y < 0 || y >= S) continue;
      const i = (y * S + x) * 4; if (buf[i + 3] === 0) continue; // seulement sur la tuile
      // coins arrondis des barres
      const lx = x - bx, ly = y - by;
      const ccx = lx < rad ? rad : lx > w - rad ? w - rad : lx;
      const ccy = ly < rad ? rad : ly > barH - rad ? barH - rad : ly;
      if (Math.hypot(lx - ccx, ly - ccy) > rad) continue;
      buf[i] = 255; buf[i + 1] = 255; buf[i + 2] = 255; buf[i + 3] = 255;
    }
    by += barH + gap;
  }
  return buf;
}

// ── Conteneur ICO multi-tailles ──────────────────────────────────────────────
const sizes = [16, 32, 48, 64, 128, 256];
const imgs = sizes.map((S) => ({ S, data: png(S, draw(S)) }));
const header = Buffer.alloc(6); header.writeUInt16LE(1, 2); header.writeUInt16LE(imgs.length, 4);
let offset = 6 + 16 * imgs.length;
const entries = [], blobs = [];
for (const im of imgs) {
  const e = Buffer.alloc(16);
  e[0] = im.S >= 256 ? 0 : im.S; e[1] = im.S >= 256 ? 0 : im.S; e.writeUInt16LE(1, 4); e.writeUInt16LE(32, 6);
  e.writeUInt32LE(im.data.length, 8); e.writeUInt32LE(offset, 12);
  entries.push(e); blobs.push(im.data); offset += im.data.length;
}
const icoPath = path.join(HERE, 'icon.ico');
fs.writeFileSync(icoPath, Buffer.concat([header, ...entries, ...blobs]));
fs.mkdirSync(path.join(ROOT, 'build-exe'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'build-exe', 'icon-preview.png'), png(256, draw(256)));
console.log(`Icône générée : ${path.relative(ROOT, icoPath)} (${sizes.join(', ')} px, accent ${accentHex})`);
console.log('Aperçu : build-exe/icon-preview.png');
