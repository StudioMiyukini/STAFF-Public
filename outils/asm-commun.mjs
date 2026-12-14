/*
 * @id     staff.outils.asm_commun
 * @do     png_schema_constantes_atlas_sprites_operateur
 * @role   bibliotheque
 * @layer  outil
 * @human  Socle partagé des outils ASM (Atlas de sprites l’opérateur v1) : décodage et encodage PNG avec zlib
 *         (sans dépendance), mini-validateur JSON Schema (sous-ensemble utilisé par asm-v1.schema.json),
 *         directions normalisées, animations standard, points du squelette et outils de miroir.
 *         Standard : /opt/staff/espace/bibliotheque/sprites/STANDARD-ASM.md
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

// ---------------------------------------------------------------- constantes du standard
export const BIBLIOTHEQUE = '/opt/staff/espace/bibliotheque/sprites';
export const SCHEMA_CHEMIN = path.join(BIBLIOTHEQUE, 'asm-v1.schema.json');

/** Ordre normalisé = index de `direction8(dxEcran, dyEcran)` de MGE (y vers le bas de l'écran). */
export const DIRECTIONS = ['S', 'SE', 'E', 'NE', 'N', 'NW', 'W', 'SW'];
export const DIRECTIONS4 = ['S', 'E', 'N', 'W'];
/** Miroirs horizontaux naturels : la direction de gauche s'obtient en retournant celle de droite. */
export const MIROIR = { W: 'E', SW: 'SE', NW: 'NE', E: 'W', SE: 'SW', NE: 'NW', S: 'S', N: 'N' };
/** Directions à dessiner au minimum quand les autres sont en miroir. */
export const DIRECTIONS_DESSINEES = ['S', 'SE', 'E', 'NE', 'N'];

/** Animations standard : images recommandées (min–max), images/s, boucle, au sol, équivalent MGE. */
export const ANIMATIONS = {
  repos: { images: 4, min: 1, max: 8, ips: 5, boucle: true, au_sol: true, mge: 'idle' },
  marche: { images: 6, min: 4, max: 8, ips: 10, boucle: true, au_sol: true, mge: 'walk' },
  course: { images: 6, min: 4, max: 8, ips: 12, boucle: true, au_sol: true, mge: 'walk' },
  saut: { images: 6, min: 4, max: 8, ips: 10, boucle: false, au_sol: false, mge: null },
  attaque: { images: 6, min: 3, max: 8, ips: 12, boucle: false, au_sol: true, mge: 'attack_melee' },
  tir: { images: 5, min: 3, max: 8, ips: 12, boucle: false, au_sol: true, mge: 'attack_ranged' },
  coup: { images: 2, min: 1, max: 4, ips: 10, boucle: false, au_sol: true, mge: null },
  mort: { images: 6, min: 3, max: 10, ips: 8, boucle: false, au_sol: false, mge: 'death' },
  travail: { images: 6, min: 4, max: 8, ips: 9, boucle: true, au_sol: true, mge: null },
  joie: { images: 4, min: 2, max: 8, ips: 8, boucle: true, au_sol: false, mge: null },
};
/** Synonymes reconnus à la conversion (anglais MGE, anciens noms de H3 / de l'Atelier). */
export const SYNONYMES = {
  idle: 'repos', walk: 'marche', run: 'course', jump: 'saut', attack: 'attaque', attack_melee: 'attaque',
  attack_ranged: 'tir', hit: 'coup', hurt: 'coup', death: 'mort', die: 'mort', work: 'travail', creuser: 'travail',
  joy: 'joie', cheer: 'joie', attente: 'repos',
};
export const PROFILS = { personnage: ['repos', 'marche'], ennemi: ['marche', 'attaque', 'mort'], batiment: ['repos'], equipement: [], calque: [], tuiles: [], decor: [] };
/** Nom d'animation sans suffixe de niveau (« attaque@2 » → « attaque »). */
export const animBase = (nom) => nom.replace(/@\d$/, '');
export const niveauDe = (nom) => (/@(\d)$/.exec(nom) ? Number(RegExp.$1) : 1);

// ---------------------------------------------------------------- autotile
/** Bits des voisins. 4 voisins : N E S W ; 8 voisins : N NE E SE S SW W NW. */
export const BITS4 = { N: 1, E: 2, S: 4, W: 8 };
export const BITS8 = { N: 1, NE: 2, E: 4, SE: 8, S: 16, SW: 32, W: 64, NW: 128 };
/** Masque 8 voisins réduit : un coin ne compte que si ses deux côtés sont présents (« blob », 47 cas). */
export function reduireMasque8(m) {
  let r = m & (1 | 4 | 16 | 64);
  if (m & 2 && m & 1 && m & 4) r |= 2;
  if (m & 8 && m & 4 && m & 16) r |= 8;
  if (m & 32 && m & 16 && m & 64) r |= 32;
  if (m & 128 && m & 64 && m & 1) r |= 128;
  return r;
}
/** Masques attendus dans un tileset : 16 (4 voisins) ou 47 (8 voisins). */
export const masquesAttendus = (voisins) => voisins === 4
  ? Array.from({ length: 16 }, (_, i) => i)
  : [...new Set(Array.from({ length: 256 }, (_, i) => reduireMasque8(i)))].sort((a, b) => a - b);

/** Points du squelette (coordonnées en pixels dans le cadre). */
export const POINTS_OBLIGATOIRES = ['tete', 'cou', 'torse', 'bassin', 'epaule_g', 'epaule_d', 'main_g', 'main_d', 'pied_g', 'pied_d'];
export const POINTS_LIBRES = ['dos', 'ceinture'];
export const POINTS = [...POINTS_OBLIGATOIRES, ...POINTS_LIBRES];
export const EMPLACEMENTS = ['tete', 'cou', 'torse', 'dos', 'ceinture', 'main_d', 'main_g', 'pieds'];
/** Emplacement d'équipement → point du squelette où il s'accroche. */
export const EMPLACEMENT_POINT = { tete: 'tete', cou: 'cou', torse: 'torse', dos: 'dos', ceinture: 'ceinture', main_d: 'main_d', main_g: 'main_g', pieds: ['pied_g', 'pied_d'] };

const DIR_FR = { sud: 'S', sud_est: 'SE', est: 'E', nord_est: 'NE', nord: 'N', nord_ouest: 'NW', ouest: 'W', sud_ouest: 'SW' };
export const DIRECTION_DEPUIS_FR = DIR_FR;

/** Nom de direction H3 / Atelier (« sud_est », « SE », « se ») → code ASM, ou null. */
export function directionNormalisee(n) {
  if (!n) return null;
  const s = String(n).trim();
  if (DIR_FR[s.toLowerCase()]) return DIR_FR[s.toLowerCase()];
  const u = s.toUpperCase().replace('O', 'W');
  return DIRECTIONS.includes(u) ? u : null;
}

/** Nom d'animation source → nom ASM (standard si synonyme connu). */
export const animationNormalisee = (n) => {
  const s = String(n).toLowerCase().replace(/[^a-z0-9_]/g, '_');
  return SYNONYMES[s] ?? s;
};

/** Point miroir : x' = largeur − x, angle opposé, gauche ↔ droite. */
export function squeletteMiroir(sq, largeur) {
  if (!sq) return sq;
  const out = {};
  for (const [nom, p] of Object.entries(sq)) {
    const cible = nom.endsWith('_g') ? nom.slice(0, -2) + '_d' : nom.endsWith('_d') ? nom.slice(0, -2) + '_g' : nom;
    out[cible] = { ...p, x: largeur - p.x, a: -(p.a ?? 0) };
  }
  return out;
}

// ---------------------------------------------------------------- PNG (zlib)
const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const TABLE_CRC = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = TABLE_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

/** Décode un PNG 8 bits non entrelacé (types 0, 2, 3, 4, 6) en RGBA. */
export function decoderPNG(buf) {
  if (!buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('PNG : signature invalide');
  let pos = 8, l = 0, h = 0, prof = 0, type = 0, entrelace = 0, plte = null, trns = null;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const nom = buf.toString('latin1', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (nom === 'IHDR') {
      l = data.readUInt32BE(0); h = data.readUInt32BE(4); prof = data[8]; type = data[9]; entrelace = data[12];
    } else if (nom === 'PLTE') plte = data;
    else if (nom === 'tRNS') trns = data;
    else if (nom === 'IDAT') idat.push(data);
    else if (nom === 'IEND') break;
    pos += 12 + len;
  }
  if (prof !== 8) throw new Error(`PNG : profondeur ${prof} bits non prise en charge (8 attendus)`);
  if (entrelace) throw new Error('PNG : entrelacement non pris en charge');
  const canaux = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  if (!canaux) throw new Error(`PNG : type de couleur ${type} non pris en charge`);
  const brut = zlib.inflateSync(Buffer.concat(idat));
  const ligne = l * canaux;
  const px = Buffer.alloc(l * h * canaux);
  for (let y = 0; y < h; y++) {
    const f = brut[y * (ligne + 1)];
    const src = brut.subarray(y * (ligne + 1) + 1, (y + 1) * (ligne + 1));
    const o = y * ligne;
    for (let x = 0; x < ligne; x++) {
      const a = x >= canaux ? px[o + x - canaux] : 0;
      const b = y > 0 ? px[o - ligne + x] : 0;
      const c = x >= canaux && y > 0 ? px[o - ligne + x - canaux] : 0;
      let v = src[x];
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      px[o + x] = v & 255;
    }
  }
  const rgba = Buffer.alloc(l * h * 4);
  for (let i = 0; i < l * h; i++) {
    const s = i * canaux, d = i * 4;
    if (type === 6) px.copy(rgba, d, s, s + 4);
    else if (type === 2) { rgba[d] = px[s]; rgba[d + 1] = px[s + 1]; rgba[d + 2] = px[s + 2]; rgba[d + 3] = 255; }
    else if (type === 0) { rgba[d] = rgba[d + 1] = rgba[d + 2] = px[s]; rgba[d + 3] = 255; }
    else if (type === 4) { rgba[d] = rgba[d + 1] = rgba[d + 2] = px[s]; rgba[d + 3] = px[s + 1]; }
    else {
      const k = px[s];
      rgba[d] = plte[k * 3]; rgba[d + 1] = plte[k * 3 + 1]; rgba[d + 2] = plte[k * 3 + 2];
      rgba[d + 3] = trns && k < trns.length ? trns[k] : 255;
    }
  }
  return { largeur: l, hauteur: h, donnees: rgba };
}

/** Encode une image RGBA en PNG (type 6, filtre « Sub », compression maximale). */
export function encoderPNG(img) {
  const { largeur: l, hauteur: h, donnees } = img;
  const brut = Buffer.alloc((l * 4 + 1) * h);
  for (let y = 0; y < h; y++) {
    const o = y * (l * 4 + 1);
    brut[o] = 1;
    for (let x = 0; x < l * 4; x++) {
      const v = donnees[y * l * 4 + x], a = x >= 4 ? donnees[y * l * 4 + x - 4] : 0;
      brut[o + 1 + x] = (v - a) & 255;
    }
  }
  const morceau = (nom, data) => {
    const tete = Buffer.alloc(8);
    tete.writeUInt32BE(data.length, 0);
    tete.write(nom, 4, 'latin1');
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(Buffer.concat([Buffer.from(nom, 'latin1'), data])), 0);
    return Buffer.concat([tete, data, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(l, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([SIGNATURE, morceau('IHDR', ihdr), morceau('IDAT', zlib.deflateSync(brut, { level: 9 })), morceau('IEND', Buffer.alloc(0))]);
}

export const lirePNG = (p) => decoderPNG(fs.readFileSync(p));
export const ecrirePNG = (p, img) => fs.writeFileSync(p, encoderPNG(img));
export const imageVide = (largeur, hauteur) => ({ largeur, hauteur, donnees: Buffer.alloc(largeur * hauteur * 4) });
export const hex = (r, g, b) => '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
export const rvb = (h) => { const s = h.replace('#', ''); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); };

// ---------------------------------------------------------------- mini JSON Schema
/**
 * Sous-ensemble de JSON Schema 2020-12 utilisé par asm-v1.schema.json : type, enum, const, required, properties,
 * additionalProperties, propertyNames, items, minItems, maxItems, minimum, maximum, minLength, pattern,
 * $ref (#/$defs/…), allOf, if/then. Renvoie la liste des erreurs « chemin : message ».
 */
export function validerSchema(valeur, schema, racine = schema, chemin = '$') {
  const err = [];
  if (schema === true || schema === undefined) return err;
  if (schema === false) return [`${chemin} : propriété non prévue par le standard`];
  if (schema.$ref) {
    const nom = schema.$ref.replace('#/$defs/', '');
    return validerSchema(valeur, racine.$defs[nom], racine, chemin);
  }
  for (const s of schema.allOf ?? []) err.push(...validerSchema(valeur, s, racine, chemin));
  if (schema.if && validerSchema(valeur, schema.if, racine, chemin).length === 0 && schema.then) {
    err.push(...validerSchema(valeur, schema.then, racine, chemin));
  }
  if (schema.type) {
    const types = [].concat(schema.type);
    const t = valeur === null ? 'null' : Array.isArray(valeur) ? 'array' : Number.isInteger(valeur) ? 'integer' : typeof valeur;
    const ok = types.some((x) => x === t || (x === 'number' && t === 'integer'));
    if (!ok) return [...err, `${chemin} : type ${t} au lieu de ${types.join('|')}`];
  }
  if (schema.const !== undefined && valeur !== schema.const) err.push(`${chemin} : doit valoir ${JSON.stringify(schema.const)}`);
  if (schema.enum && !schema.enum.includes(valeur)) err.push(`${chemin} : « ${valeur} » hors liste (${schema.enum.join(', ')})`);
  if (typeof valeur === 'number') {
    if (schema.minimum !== undefined && valeur < schema.minimum) err.push(`${chemin} : ${valeur} < ${schema.minimum}`);
    if (schema.maximum !== undefined && valeur > schema.maximum) err.push(`${chemin} : ${valeur} > ${schema.maximum}`);
  }
  if (typeof valeur === 'string') {
    if (schema.minLength !== undefined && valeur.length < schema.minLength) err.push(`${chemin} : texte trop court`);
    if (schema.pattern && !new RegExp(schema.pattern).test(valeur)) err.push(`${chemin} : « ${valeur} » ne respecte pas ${schema.pattern}`);
  }
  if (Array.isArray(valeur)) {
    if (schema.minItems !== undefined && valeur.length < schema.minItems) err.push(`${chemin} : au moins ${schema.minItems} élément(s)`);
    if (schema.maxItems !== undefined && valeur.length > schema.maxItems) err.push(`${chemin} : au plus ${schema.maxItems} élément(s)`);
    if (schema.items) valeur.forEach((v, i) => err.push(...validerSchema(v, schema.items, racine, `${chemin}[${i}]`)));
  }
  if (valeur && typeof valeur === 'object' && !Array.isArray(valeur)) {
    for (const r of schema.required ?? []) if (!(r in valeur)) err.push(`${chemin} : « ${r} » obligatoire`);
    for (const [k, v] of Object.entries(valeur)) {
      if (schema.propertyNames) err.push(...validerSchema(k, schema.propertyNames, racine, `${chemin} (clé « ${k} »)`));
      if (schema.properties && k in schema.properties) err.push(...validerSchema(v, schema.properties[k], racine, `${chemin}.${k}`));
      else if (schema.additionalProperties !== undefined) err.push(...validerSchema(v, schema.additionalProperties, racine, `${chemin}.${k}`));
    }
  }
  return err;
}

export const lireSchema = () => JSON.parse(fs.readFileSync(SCHEMA_CHEMIN, 'utf8'));

// ---------------------------------------------------------------- lecture d'un atlas ASM
/** Rectangle source d'une image (grille : colonne × ligne ; libre : x, y donnés). */
export function rectImage(atlas, entree, k) {
  const { l, h } = atlas.cadre;
  const im = entree.images[k];
  if (atlas.disposition === 'grille') return { x: k * l, y: entree.ligne * h, l, h };
  return { x: im.x, y: im.y, l: im.l ?? l, h: im.h ?? h };
}

/** Parcourt chaque image dessinée : rappel(anim, dir, k, rect, image, entree). */
export function pourChaqueImage(atlas, rappel) {
  for (const [anim, a] of Object.entries(atlas.animations ?? {})) {
    for (const [dir, e] of Object.entries(a.directions ?? {})) {
      if (!e.images) continue;
      e.images.forEach((im, k) => rappel(anim, dir, k, rectImage(atlas, e, k), im, e));
    }
  }
}

export const estPrincipal = (metaUrl) => process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(metaUrl);
