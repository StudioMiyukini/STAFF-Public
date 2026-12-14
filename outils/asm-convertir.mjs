#!/usr/bin/env node
/*
 * @id     staff.outils.asm_convertir
 * @do     convertir_atlas_h3_atelier_vers_asm
 * @role   outil_agent
 * @layer  outil
 * @human  Convertit un atlas de la session H3 Linux (lot 2 : frameSize, pivot, palette, frames, animations
 *         « marche_est ») ou de l'Atelier sprites de gen (même forme + duration, direction, row) vers l'ASM v1.
 *         Directions déduites du suffixe (sud_est → SE) ou de `direction` ; animations sans direction placées
 *         par --dir anim=DIR (défaut S) ; synonymes ramenés aux noms standard (creuser → travail, walk → marche).
 *         Directions manquantes : miroir déclaré si la direction symétrique existe, sinon repli sur la plus
 *         proche (déclaré, signalé par asm-valider). Squelette : repris de la source (points OpenPose / DWPose
 *         via --points) ou estimé sur l'image (--squelette heuristique). PNG copié tel quel (ou --corriger).
 *
 * Usage : node asm-convertir.mjs <source.json> --id demo [--sortie <dossier>] [--nom "Démo"]
 *           [--dir repos=S --dir creuser=E] [--squelette heuristique|aucun] [--morpho chibi|standard]
 *           [--points keypoints.json] [--rendu ancrage|complet] [--tenue salopette] [--pixels-par-metre 64]
 *           [--max-couleurs 32] [--licence "…"] [--outil "…"] [--modele "…"] [--graine N] [--corriger]
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  ANIMATIONS, DIRECTIONS, MIROIR, POINTS, animationNormalisee, directionNormalisee, lirePNG, ecrirePNG,
  rectImage, estPrincipal,
} from './asm-commun.mjs';
import { corrigerAtlas, validerAtlas, rapport } from './asm-valider.mjs';

const SUFFIXES = ['sud_est', 'sud_ouest', 'nord_est', 'nord_ouest', 'sud', 'nord', 'est', 'ouest', 'se', 'sw', 'ne', 'nw', 's', 'n', 'e', 'w'];

/** « marche_sud_est » → { anim: 'marche', dir: 'SE' } ; sans suffixe → dir null. */
export function decouperNom(nom) {
  for (const s of SUFFIXES) {
    if (nom.endsWith('_' + s)) return { anim: nom.slice(0, -s.length - 1), dir: directionNormalisee(s) };
  }
  return { anim: nom, dir: null };
}

// ---------------------------------------------------------------- squelette estimé sur l'image
/** Fractions de la hauteur du dessin (depuis le haut) par morphologie. `tete` = sommet du crâne (où se pose un chapeau). */
export const MORPHO = {
  chibi: { tete: .2, cou: .44, epaules: .5, torse: .58, ceinture: .68, bassin: .76, mains: .66, dos: .55 },
  standard: { tete: .12, cou: .3, epaules: .34, torse: .45, ceinture: .55, bassin: .6, mains: .6, dos: .42 },
};
/** Profondeur des points par direction (le côté droit du personnage regarde la caméra en SE, E, NE). */
const Z = {
  S: { main_d: 1, main_g: 1, dos: -1 }, SE: { main_d: 1, main_g: -1, dos: -1 }, E: { main_d: 1, main_g: -1, dos: -1 },
  NE: { main_d: 1, main_g: -1, dos: 1 }, N: { main_d: -1, main_g: -1, dos: 1 }, NW: { main_d: -1, main_g: 1, dos: 1 },
  W: { main_d: -1, main_g: 1, dos: -1 }, SW: { main_d: -1, main_g: 1, dos: -1 },
};
/** Côté de l'image où se trouve la droite du personnage : -1 gauche, +1 droite, 0 profil. */
const COTE_DROIT = { S: -1, SE: -1, SW: -1, N: 1, NE: 1, NW: 1, E: 0, W: 0 };

export function estimerSquelette(img, r, dir, morpho = 'chibi') {
  const f = MORPHO[morpho] ?? MORPHO.chibi;
  const op = (x, y) => img.donnees[((r.y + y) * img.largeur + r.x + x) * 4 + 3] >= 128;
  let y0 = -1, y1 = -1;
  for (let y = 0; y < r.h && y0 < 0; y++) for (let x = 0; x < r.l; x++) if (op(x, y)) { y0 = y; break; }
  for (let y = r.h - 1; y >= 0 && y1 < 0; y--) for (let x = 0; x < r.l; x++) if (op(x, y)) { y1 = y; break; }
  if (y0 < 0) return null;
  const H = y1 - y0 + 1;
  const rangee = (fr) => {
    const y = Math.min(y1, Math.round(y0 + fr * H));
    let g = -1, d = -1, s = 0, n = 0;
    for (let x = 0; x < r.l; x++) if (op(x, y)) { if (g < 0) g = x; d = x; s += x; n++; }
    return n ? { y, g, d, c: s / n } : { y, g: r.l / 2, d: r.l / 2, c: r.l / 2 };
  };
  const tete = rangee(f.tete), cou = rangee(f.cou), ep = rangee(f.epaules), torse = rangee(f.torse);
  const ceinture = rangee(f.ceinture), bassin = rangee(f.bassin), mains = rangee(f.mains), dos = rangee(f.dos);
  const cx = torse.c, largeur = ep.d - ep.g;
  const cote = COTE_DROIT[dir];
  const z = Z[dir];
  const pt = (x, y, zz = 0) => ({ x: Math.round(x), y: Math.round(y), a: 0, z: zz });
  const sq = { tete: pt(tete.c, tete.y, 2), cou: pt(cou.c, cou.y, 1), torse: pt(cx, torse.y), bassin: pt(bassin.c, bassin.y), ceinture: pt(ceinture.c, ceinture.y, 1) };
  sq.dos = pt(cx, dos.y, z.dos);
  if (cote === 0) {
    sq.epaule_d = pt(cx + largeur * .1, ep.y, z.main_d); sq.epaule_g = pt(cx - largeur * .1, ep.y, z.main_g);
    sq.main_d = pt(cx + largeur * .2, mains.y, z.main_d); sq.main_g = pt(cx - largeur * .2, mains.y, z.main_g);
  } else {
    const [xd, xg] = cote < 0 ? [ep.g, ep.d] : [ep.d, ep.g];
    const [md, mg] = cote < 0 ? [mains.g, mains.d] : [mains.d, mains.g];
    sq.epaule_d = pt(xd + (xg - xd) * .18, ep.y, z.main_d); sq.epaule_g = pt(xg + (xd - xg) * .18, ep.y, z.main_g);
    sq.main_d = pt(md - cote * 1, mains.y, z.main_d); sq.main_g = pt(mg + cote * 1, mains.y, z.main_g);
  }
  // Pieds : centres des pixels des 3 rangées du bas, de part et d'autre du centre.
  let sg = 0, ng = 0, sd = 0, nd = 0;
  const milieu = bassin.c;
  for (let y = Math.max(0, y1 - 2); y <= y1; y++) for (let x = 0; x < r.l; x++) if (op(x, y)) { if (x < milieu) { sg += x; ng++; } else { sd += x; nd++; } }
  const gauche = pt(ng ? sg / ng : milieu - 2, y1 + 1), droite = pt(nd ? sd / nd : milieu + 2, y1 + 1);
  if (cote < 0) { sq.pied_d = gauche; sq.pied_g = droite; } else { sq.pied_d = droite; sq.pied_g = gauche; }
  return sq;
}

/** Noms OpenPose / COCO (DWPose) → points ASM ; les hanches donnent le bassin. */
const COCO = {
  nose: 'tete', head: 'tete', neck: 'cou', r_shoulder: 'epaule_d', l_shoulder: 'epaule_g', r_wrist: 'main_d', l_wrist: 'main_g',
  r_ankle: 'pied_d', l_ankle: 'pied_g', right_shoulder: 'epaule_d', left_shoulder: 'epaule_g', right_wrist: 'main_d',
  left_wrist: 'main_g', right_ankle: 'pied_d', left_ankle: 'pied_g',
};
export function pointsDepuisSource(src) {
  if (!src) return null;
  const out = {};
  for (const [k, v] of Object.entries(src)) {
    const p = Array.isArray(v) ? { x: v[0], y: v[1] } : v;
    const nom = POINTS.includes(k) ? k : COCO[k.toLowerCase()];
    if (nom) out[nom] = { x: Math.round(p.x), y: Math.round(p.y), a: p.a ?? 0, z: p.z ?? 0 };
  }
  const hg = src.l_hip ?? src.left_hip, hd = src.r_hip ?? src.right_hip;
  if (!out.bassin && hg && hd) {
    const [a, b] = [hg, hd].map((v) => (Array.isArray(v) ? { x: v[0], y: v[1] } : v));
    out.bassin = { x: Math.round((a.x + b.x) / 2), y: Math.round((a.y + b.y) / 2), a: 0, z: 0 };
  }
  if (!out.torse && out.cou && out.bassin) out.torse = { x: Math.round((out.cou.x + out.bassin.x) / 2), y: Math.round((out.cou.y + out.bassin.y) / 2), a: 0, z: 0 };
  return out;
}

/** Événements posés par défaut (à ajuster à la main) : pas, impact, tir, fin. */
export function evenementsParDefaut(anim, k, n) {
  const base = anim.replace(/@\d$/, '');
  if ((base === 'marche' || base === 'course') && (k === 0 || k === Math.floor(n / 2))) return 'pas';
  if ((base === 'attaque' || base === 'travail') && k === Math.floor(n * .5)) return 'impact';
  if (base === 'tir' && k === Math.floor(n * .4)) return 'tir';
  if (base === 'mort' && k === n - 1) return 'fin';
  return null;
}

// ---------------------------------------------------------------- conversion
export function convertir(src, img, o = {}) {
  const W = src.frameSize?.w ?? src.cadre?.l, H = src.frameSize?.h ?? src.cadre?.h;
  if (!W || !H || !src.frames || !src.animations) throw new Error('source non reconnue : frameSize, frames et animations attendus (H3 lot 2 ou Atelier)');
  const journal = [];
  const dirsForcees = o.dirs ?? {};
  const clips = {}; // anim -> dir -> { noms, ips, boucle }
  for (const [nomSrc, a] of Object.entries(src.animations)) {
    const { anim: brut, dir: dirNom } = decouperNom(nomSrc);
    const dir = directionNormalisee(a.direction) ?? dirNom ?? directionNormalisee(dirsForcees[nomSrc] ?? dirsForcees[brut]) ?? (o.directionDefaut ?? 'S');
    const anim = animationNormalisee(brut);
    if (anim !== brut) journal.push(`animation « ${brut} » renommée « ${anim} »`);
    if (!dirNom && !a.direction) journal.push(`« ${nomSrc} » sans direction : placée en ${dir}`);
    clips[anim] ??= {};
    const deja = clips[anim][dir];
    if (deja && deja.noms.length >= a.frames.length) { journal.push(`${anim}/${dir} : « ${nomSrc} » ignorée (${deja.noms.length} image(s) déjà présentes)`); continue; }
    if (deja) journal.push(`${anim}/${dir} : remplacée par « ${nomSrc} » (${a.frames.length} images au lieu de ${deja.noms.length})`);
    clips[anim][dir] = { noms: a.frames, ips: a.fps ?? ANIMATIONS[anim]?.ips ?? 8, boucle: a.loop ?? true };
  }
  // Grille ou cadres libres ?
  let grille = true;
  for (const c of Object.values(clips)) for (const e of Object.values(c)) {
    const fs0 = e.noms.map((n) => src.frames[n]);
    if (fs0.some((f) => !f)) throw new Error(`cadre manquant dans ${e.noms.join(', ')}`);
    if (fs0.some((f, k) => f.x !== k * W || f.y !== fs0[0].y || f.y % H || (f.w ?? W) !== W || (f.h ?? H) !== H)) grille = false;
  }
  const points = o.points ?? {};
  const animations = {};
  for (const [anim, c] of Object.entries(clips)) {
    const premier = Object.values(c)[0];
    const std = ANIMATIONS[anim];
    const out = { ips: premier.ips, boucle: premier.boucle };
    if (std && std.au_sol === false) out.au_sol = false;
    if (std?.mge) out.mge = std.mge;
    out.directions = {};
    for (const d of DIRECTIONS) {
      const e = c[d];
      if (!e) continue;
      const entree = {};
      const fr = e.noms.map((n) => src.frames[n]);
      if (grille) entree.ligne = fr[0].y / H;
      entree.images = fr.map((f, k) => {
        const im = grille ? {} : { x: f.x, y: f.y };
        if (f.duration && Math.round(f.duration) !== Math.round(1000 / e.ips)) im.duree = Math.round(f.duration);
        const evt = evenementsParDefaut(anim, k, fr.length);
        if (evt) im.evenements = [evt];
        const nomCadre = e.noms[k];
        const sq = pointsDepuisSource(points[nomCadre] ?? f.squelette ?? f.keypoints);
        if (sq && Object.keys(sq).length) im.squelette = sq;
        else if (o.squelette === 'heuristique' && img) {
          const r = { x: f.x, y: f.y, l: f.w ?? W, h: f.h ?? H };
          const est = estimerSquelette(img, r, d, o.morpho);
          if (est) im.squelette = est;
        }
        return im;
      });
      out.directions[d] = entree;
    }
    // Directions manquantes : miroir si possible, sinon repli sur la plus proche dessinée.
    for (const d of DIRECTIONS) {
      if (out.directions[d]) continue;
      const m = MIROIR[d];
      if (m !== d && out.directions[m]?.images) { out.directions[d] = { miroir_de: m }; journal.push(`${anim}/${d} : miroir de ${m}`); continue; }
      const i = DIRECTIONS.indexOf(d);
      for (const pas of [1, -1, 2, -2, 3, -3, 4]) {
        const v = DIRECTIONS[(i + pas + 8) % 8];
        if (out.directions[v]?.images) { out.directions[d] = { repli_de: v }; journal.push(`${anim}/${d} : absente, repli sur ${v} (à dessiner)`); break; }
      }
    }
    animations[anim] = out;
  }
  // Palette : celle de la source, sinon les couleurs de l'image.
  let couleurs = (src.palette ?? []).map((c) => c.toLowerCase());
  if (!couleurs.length && img) {
    const s = new Set();
    for (let i = 0; i < img.donnees.length; i += 4) if (img.donnees[i + 3] >= 128) s.add('#' + [0, 1, 2].map((k) => img.donnees[i + k].toString(16).padStart(2, '0')).join(''));
    couleurs = [...s];
  }
  const maxCouleurs = o.maxCouleurs ?? Math.max(32, couleurs.length <= 256 ? couleurs.length : 32);
  const atlas = {
    asm: 1,
    type: o.type ?? 'personnage',
    id: o.id,
    ...(o.nom ? { nom: o.nom } : {}),
    version: o.version ?? '1.0.0',
    image: `${o.id}.png`,
    cadre: { l: W, h: H },
    pivot: { x: src.pivot?.x ?? W / 2, y: src.pivot?.y ?? H - 2 },
    echelle: o.echelle ?? 3,
    pixels_par_metre: o.pixelsParMetre ?? 64,
    palette: { couleurs: [...new Set(couleurs)].slice(0, 256), max: Math.min(256, maxCouleurs), alpha: 'binaire' },
    directions: { nombre: 8, ordre: DIRECTIONS },
    disposition: grille ? 'grille' : 'libre',
    rendu: o.rendu ?? 'ancrage',
    ...(o.tenue ? { tenue: o.tenue } : {}),
    animations,
    provenance: {
      outil: o.outil ?? 'H3 Linux lot 2 (FLUX.2 klein + squelettes)',
      ...(o.modele ? { modele: o.modele } : {}),
      ...(o.graine !== undefined ? { graine: o.graine } : {}),
      licence: o.licence ?? 'l’opérateur, usage interne',
      date: o.date ?? new Date().toISOString().slice(0, 10),
      source: o.source ?? '',
      squelette: Object.values(animations).some((a) => Object.values(a.directions).some((e) => e.images?.some((im) => im.squelette)))
        ? (o.squelette === 'heuristique' && !Object.keys(points).length ? 'estimation' : 'generation') : 'aucun',
    },
  };
  if (atlas.provenance.squelette === 'aucun' && atlas.rendu === 'ancrage') { atlas.rendu = 'complet'; atlas.tenue ??= 'origine'; journal.push('pas de squelette : rendu « complet »'); }
  return { atlas, journal };
}

function main() {
  const args = process.argv.slice(2);
  const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : d; };
  const drap = (n) => { const i = args.indexOf(n); if (i >= 0) args.splice(i, 1); return i >= 0; };
  const dirs = {};
  for (let i = args.indexOf('--dir'); i >= 0; i = args.indexOf('--dir')) { const [k, v] = args.splice(i, 2)[1].split('='); dirs[k] = v; }
  const o = {
    id: opt('--id'), nom: opt('--nom'), dirs, squelette: opt('--squelette', 'heuristique'), morpho: opt('--morpho', 'chibi'),
    rendu: opt('--rendu'), tenue: opt('--tenue'), pixelsParMetre: Number(opt('--pixels-par-metre', '64')),
    maxCouleurs: opt('--max-couleurs') ? Number(opt('--max-couleurs')) : undefined, licence: opt('--licence'), outil: opt('--outil'),
    modele: opt('--modele'), graine: opt('--graine'), directionDefaut: directionNormalisee(opt('--direction-defaut', 'S')),
  };
  const pts = opt('--points');
  const sortie = opt('--sortie', '.');
  const corriger = drap('--corriger');
  const source = args[0];
  if (!source || !o.id) { console.error('Usage : node asm-convertir.mjs <source.json> --id <id> [--sortie <dossier>] [options]'); process.exit(2); }
  if (o.graine !== undefined && /^\d+$/.test(o.graine)) o.graine = Number(o.graine);
  if (pts) o.points = JSON.parse(fs.readFileSync(pts, 'utf8'));
  const src = JSON.parse(fs.readFileSync(source, 'utf8'));
  const png = path.join(path.dirname(source), src.image);
  let img = lirePNG(png);
  o.source = path.resolve(source);
  let { atlas, journal } = convertir(src, img, o);
  if (corriger) { const c = corrigerAtlas(atlas, img); atlas = c.atlas; img = c.img; journal.push(...c.journal); }
  fs.mkdirSync(sortie, { recursive: true });
  const jsonOut = path.join(sortie, `${o.id}.asm.json`);
  ecrirePNG(path.join(sortie, atlas.image), img);
  fs.writeFileSync(jsonOut, JSON.stringify(atlas, null, 1) + '\n');
  console.log(`Converti → ${jsonOut} (${atlas.disposition}, ${Object.keys(atlas.animations).length} animations)`);
  for (const j of journal) console.log(`  ~ ${j}`);
  const res = validerAtlas(atlas, img);
  console.log(rapport(jsonOut, res));
  process.exit(res.ok ? 0 : 1);
}

if (estPrincipal(import.meta.url)) main();
