#!/usr/bin/env node
/*
 * @id     staff.outils.asm_valider
 * @do     controler_et_corriger_atlas_sprites_asm
 * @role   outil_agent
 * @layer  outil
 * @human  Contrôle d'un atlas ASM v1 (Atlas de sprites l’opérateur) avant intégration dans MGE : schéma, cadres dans
 *         l'image, couleurs et alpha binaire, cadres vides ou qui touchent le bord, pieds sur le pivot d'une image
 *         à l'autre, directions complètes ou miroirs déclarés, animations obligatoires du profil, squelette
 *         (points obligatoires, dans le cadre, sans saut aberrant) et atlas d'équipement (5 directions dessinées,
 *         point d'attache). Rapport en français ; code de sortie 1 si une erreur subsiste.
 *         --corriger : corrections sûres (alpha binaire, quantification sur la palette, recentrage des pieds sur
 *         le pivot), écrites dans <id>.corrige.png / .asm.json (ou sur place avec --sur-place, copie .bak).
 *
 * Usage : node asm-valider.mjs <atlas.asm.json> [--profil personnage|equipement|decor] [--corriger [--sur-place]]
 *                              [--tolerance-pivot 2] [--saut-max 0.25] [--json]
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  ANIMATIONS, DIRECTIONS, DIRECTIONS4, DIRECTIONS_DESSINEES, POINTS_OBLIGATOIRES, PROFILS, EMPLACEMENTS,
  animBase, masquesAttendus,
  lireSchema, validerSchema, lirePNG, ecrirePNG, rectImage, pourChaqueImage, hex, rvb, estPrincipal,
} from './asm-commun.mjs';

// ---------------------------------------------------------------- analyse des pixels d'un cadre
/** Boîte des pixels opaques, couleurs, alpha non binaire, pieds (centre des 3 rangées les plus basses). */
export function analyserCadre(img, r) {
  const { largeur, donnees } = img;
  let x0 = Infinity, y0 = Infinity, x1 = -1, y1 = -1, semi = 0, opaques = 0;
  const couleurs = new Map();
  for (let y = r.y; y < r.y + r.h; y++) {
    for (let x = r.x; x < r.x + r.l; x++) {
      const i = (y * largeur + x) * 4, a = donnees[i + 3];
      if (a !== 0 && a !== 255) semi++;
      if (a >= 128) {
        opaques++;
        const c = hex(donnees[i], donnees[i + 1], donnees[i + 2]);
        couleurs.set(c, (couleurs.get(c) ?? 0) + 1);
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (!opaques) return { vide: true, semi, couleurs, opaques };
  let sx = 0, n = 0;
  for (let y = Math.max(y0, y1 - 2); y <= y1; y++) {
    for (let x = x0; x <= x1; x++) if (donnees[(y * largeur + x) * 4 + 3] >= 128) { sx += x; n++; }
  }
  return {
    vide: false, semi, couleurs, opaques,
    boite: { x0: x0 - r.x, y0: y0 - r.y, x1: x1 - r.x, y1: y1 - r.y },
    pieds: { x: sx / n - r.x + .5, y: y1 - r.y + 1 },
  };
}

const distance = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

// ---------------------------------------------------------------- contrôle
export function validerAtlas(atlas, img, opts = {}) {
  const erreurs = [], avert = [], infos = [];
  const tolPivot = opts.tolerancePivot ?? 2;
  const sautMax = opts.sautMax ?? .25;
  const profil = opts.profil ?? (atlas.type in PROFILS ? atlas.type : 'decor');

  // 1. Schéma
  const sch = validerSchema(atlas, lireSchema());
  sch.forEach((e) => erreurs.push(`schéma ${e}`));
  if (sch.length) return { erreurs, avertissements: avert, infos, ok: false };

  if (atlas.type === 'tuiles') return validerTuiles(atlas, img, { erreurs, avertissements: avert, infos });
  const { l, h } = atlas.cadre;
  const pal = new Set(atlas.palette.couleurs.map((c) => c.toLowerCase()));
  if (atlas.palette.couleurs.length > atlas.palette.max) erreurs.push(`palette : ${atlas.palette.couleurs.length} couleurs déclarées pour un maximum de ${atlas.palette.max}`);
  if (atlas.pivot.x < 0 || atlas.pivot.x > l || atlas.pivot.y < 0 || atlas.pivot.y > h) erreurs.push(`pivot (${atlas.pivot.x}, ${atlas.pivot.y}) hors du cadre ${l}×${h}`);
  if (img) infos.push(`image ${atlas.image} : ${img.largeur}×${img.hauteur}, cadre ${l}×${h}, pivot (${atlas.pivot.x}, ${atlas.pivot.y})`);

  // 2. Directions et animations
  const attendues = atlas.directions.nombre === 8 ? DIRECTIONS : atlas.directions.nombre === 4 ? DIRECTIONS4 : ['S'];
  if (atlas.directions.ordre && atlas.directions.ordre.join() !== attendues.join()) erreurs.push(`directions.ordre doit être ${attendues.join(', ')}`);
  const niveaux = atlas.niveaux ?? 1;
  for (let n = 1; n <= niveaux; n++) {
    for (const obligatoire of PROFILS[profil] ?? []) {
      const nomN = n === 1 ? obligatoire : `${obligatoire}@${n}`;
      if (!atlas.animations[nomN]) erreurs.push(`profil ${profil} : animation « ${nomN} » obligatoire absente`);
    }
  }
  for (const nom of Object.keys(atlas.animations)) {
    const n = Number(nom.split('@')[1] ?? 1);
    if (n > niveaux) erreurs.push(`« ${nom} » : niveau ${n} au-delà de niveaux=${niveaux}`);
  }
  for (const [nom, a] of Object.entries(atlas.animations)) {
    const std = ANIMATIONS[animBase(nom)];
    // Événements de synchronisation (son, pixelfx) : impact pour les attaques, tir pour les tirs.
    const evts = new Set(Object.values(a.directions).flatMap((e) => (e.images ?? []).flatMap((im) => im.evenements ?? [])));
    const attendu = { attaque: 'impact', tir: 'tir' }[animBase(nom)];
    if (attendu && !evts.has(attendu)) {
      const msg = `${nom} : aucun événement « ${attendu} » (synchronisation du son et de pixelfx)`;
      (['ennemi', 'batiment'].includes(atlas.type) ? erreurs : avert).push(msg);
    }
    if (animBase(nom) === 'marche' && !evts.has('pas')) avert.push(`${nom} : aucun événement « pas »`);
    if (!std && atlas.type !== 'equipement') avert.push(`animation « ${nom} » hors liste standard (${Object.keys(ANIMATIONS).join(', ')})`);
    for (const d of attendues) {
      const e = a.directions[d];
      if (!e) { erreurs.push(`${nom} : direction ${d} absente (ni images, ni miroir_de, ni repli_de)`); continue; }
      const sources = [e.images && 'images', e.miroir_de && 'miroir_de', e.repli_de && 'repli_de'].filter(Boolean);
      if (sources.length !== 1) { erreurs.push(`${nom}/${d} : une seule source attendue parmi images, miroir_de, repli_de (${sources.join(', ') || 'aucune'})`); continue; }
      const src = e.miroir_de ?? e.repli_de;
      if (src && !a.directions[src]?.images) erreurs.push(`${nom}/${d} : ${e.miroir_de ? 'miroir_de' : 'repli_de'} ${src} qui n'a pas d'images dessinées`);
      if (e.repli_de) avert.push(`${nom}/${d} : remplacée par ${e.repli_de} (repli déclaré, à dessiner)`);
      if (atlas.type === 'equipement' && DIRECTIONS_DESSINEES.includes(d) && !e.images && atlas.directions.nombre === 8) erreurs.push(`équipement : direction ${d} à dessiner (S, SE, E, NE, N), les autres en miroir`);
    }
    for (const d of Object.keys(a.directions)) if (!attendues.includes(d)) erreurs.push(`${nom} : direction ${d} en trop pour ${atlas.directions.nombre} directions`);
    if (std) {
      for (const e of Object.values(a.directions)) {
        if (e.images && (e.images.length < std.min || e.images.length > std.max)) avert.push(`${nom} : ${e.images.length} image(s) (conseillé ${std.images}, de ${std.min} à ${std.max})`);
      }
      if (a.boucle !== std.boucle) avert.push(`${nom} : boucle=${a.boucle} alors que le standard dit ${std.boucle}`);
    }
    if (atlas.disposition === 'grille') {
      for (const [d, e] of Object.entries(a.directions)) {
        if (e.images && e.ligne === undefined) erreurs.push(`${nom}/${d} : « ligne » obligatoire en disposition grille`);
        if (e.images?.some((im) => im.x !== undefined || im.y !== undefined)) erreurs.push(`${nom}/${d} : x, y interdits en grille (calculés : colonne × ligne)`);
      }
    } else {
      for (const [d, e] of Object.entries(a.directions)) {
        if (e.images?.some((im) => im.x === undefined || im.y === undefined)) erreurs.push(`${nom}/${d} : x et y obligatoires en disposition libre`);
      }
    }
  }
  if (erreurs.length && !img) return { erreurs, avertissements: avert, infos, ok: false };

  // 3. Pixels de chaque cadre
  const couleursTotal = new Set();
  const horsPalette = new Set();
  let semi = 0;
  const parClip = new Map();
  const lignes = new Set();
  pourChaqueImage(atlas, (anim, dir, k, r, im, e) => {
    const nom = `${anim}/${dir}#${k + 1}`;
    if (atlas.disposition === 'grille') lignes.add(e.ligne);
    if (!img) return;
    if (r.x < 0 || r.y < 0 || r.x + r.l > img.largeur || r.y + r.h > img.hauteur) { erreurs.push(`${nom} : cadre (${r.x}, ${r.y}, ${r.l}×${r.h}) hors de l'image`); return; }
    const an = analyserCadre(img, r);
    semi += an.semi;
    for (const c of an.couleurs.keys()) { couleursTotal.add(c); if (!pal.has(c)) horsPalette.add(c); }
    if (an.vide) { erreurs.push(`${nom} : cadre vide`); return; }
    const b = an.boite;
    if (b.x0 === 0 || b.y0 === 0 || b.x1 === r.l - 1) avert.push(`${nom} : le dessin touche le bord du cadre (risque de coupe)`);
    if (!parClip.has(`${anim}/${dir}`)) parClip.set(`${anim}/${dir}`, []);
    parClip.get(`${anim}/${dir}`).push({ k, an, im });
    // Pieds sur le pivot (animations au sol)
    const auSol = atlas.animations[anim].au_sol ?? ANIMATIONS[animBase(anim)]?.au_sol ?? true;
    if (auSol && atlas.type !== 'equipement') {
      const dy = an.pieds.y - atlas.pivot.y;
      if (Math.abs(dy) > tolPivot) erreurs.push(`${nom} : pieds à y=${an.pieds.y}, pivot à y=${atlas.pivot.y} (écart ${dy > 0 ? '+' : ''}${dy} px > ${tolPivot})`);
    }
    // Squelette
    const sq = im.squelette;
    if (atlas.rendu === 'ancrage') {
      if (!sq) erreurs.push(`${nom} : squelette absent (rendu « ancrage »)`);
      else for (const p of POINTS_OBLIGATOIRES) if (!sq[p]) erreurs.push(`${nom} : point « ${p} » absent du squelette`);
    }
    for (const [p, v] of Object.entries(sq ?? {})) {
      if (v.x < 0 || v.x > r.l || v.y < 0 || v.y > r.h) erreurs.push(`${nom} : point « ${p} » (${v.x}, ${v.y}) hors du cadre`);
    }
    // Attache d'équipement
    if (atlas.type === 'equipement') {
      const at = im.attache ?? atlas.attache;
      if (at.x < 0 || at.x > r.l || at.y < 0 || at.y > r.h) erreurs.push(`${nom} : point d'attache (${at.x}, ${at.y}) hors du cadre`);
    }
  });

  if (img) {
    if (semi) erreurs.push(`alpha non binaire : ${semi} pixel(s) semi-transparents (--corriger les binarise)`);
    if (couleursTotal.size > atlas.palette.max) erreurs.push(`${couleursTotal.size} couleurs opaques pour un maximum de ${atlas.palette.max} (--corriger quantifie)`);
    if (horsPalette.size) erreurs.push(`${horsPalette.size} couleur(s) hors palette déclarée (ex. ${[...horsPalette].slice(0, 4).join(', ')}) (--corriger quantifie)`);
    infos.push(`${couleursTotal.size} couleur(s) opaques utilisées, palette de ${atlas.palette.couleurs.length} (max ${atlas.palette.max})`);
  }

  // 4. Cohérence d'une image à l'autre dans un clip
  for (const [clip, liste] of parClip) {
    const anim = clip.split('/')[0];
    const auSol = atlas.animations[anim].au_sol ?? ANIMATIONS[animBase(anim)]?.au_sol ?? true;
    if (auSol && atlas.type !== 'equipement' && liste.length > 1) {
      const ys = liste.map((f) => f.an.pieds.y), xs = liste.map((f) => f.an.pieds.x);
      const ey = Math.max(...ys) - Math.min(...ys), ex = Math.max(...xs) - Math.min(...xs);
      if (ey > 1) erreurs.push(`${clip} : les pieds sautent de ${ey} px en hauteur d'une image à l'autre`);
      if (ex > l * .25) avert.push(`${clip} : le centre des pieds se déplace de ${ex.toFixed(1)} px (personnage qui glisse ?)`);
    }
    const max = sautMax * h;
    for (let i = 1; i < liste.length; i++) {
      const a = liste[i - 1].im.squelette, b = liste[i].im.squelette;
      if (!a || !b) continue;
      for (const p of Object.keys(b)) {
        if (a[p] && distance(a[p], b[p]) > max) erreurs.push(`${clip} : le point « ${p} » saute de ${distance(a[p], b[p]).toFixed(1)} px entre les images ${i} et ${i + 1} (> ${max.toFixed(1)})`);
      }
    }
  }
  if (atlas.provenance.licence === '') erreurs.push('provenance.licence vide');
  if (atlas.rendu === 'ancrage' && atlas.provenance.squelette === undefined) avert.push('provenance.squelette non renseignée (generation, estimation ou manuel)');
  if (atlas.type === 'equipement' && !EMPLACEMENTS.includes(atlas.emplacement)) erreurs.push(`emplacement « ${atlas.emplacement} » inconnu`);
  return { erreurs, avertissements: avert, infos, ok: erreurs.length === 0 };
}

// ---------------------------------------------------------------- tilesets (autotile)
function validerTuiles(atlas, img, res) {
  const { erreurs, infos } = res;
  const { l, h } = atlas.cadre;
  const attendus = masquesAttendus(atlas.tuiles.voisins);
  const pal = new Set(atlas.palette.couleurs.map((c) => c.toLowerCase()));
  const couleurs = new Set();
  let semi = 0, n = 0;
  const controler = (nom, t) => {
    n++;
    if (!img) return;
    const r = { x: t.x, y: t.y, l, h };
    if (r.x + l > img.largeur || r.y + h > img.hauteur) { erreurs.push(`${nom} : tuile (${t.x}, ${t.y}) hors de l'image`); return; }
    const an = analyserCadre(img, r);
    semi += an.semi;
    for (const c of an.couleurs.keys()) couleurs.add(c);
    if (an.vide) erreurs.push(`${nom} : tuile vide`);
  };
  for (const [terrain, t] of Object.entries(atlas.tuiles.terrains)) {
    if (t.autotile) {
      if (!t.masques) { erreurs.push(`${terrain} : autotile sans « masques »`); continue; }
      const manquants = attendus.filter((m) => !t.masques[m]);
      if (manquants.length) erreurs.push(`${terrain} : ${manquants.length} masque(s) manquant(s) sur ${attendus.length} (${manquants.slice(0, 12).join(', ')}${manquants.length > 12 ? '…' : ''})`);
      for (const m of Object.keys(t.masques)) if (!attendus.includes(Number(m))) erreurs.push(`${terrain} : masque ${m} impossible en ${atlas.tuiles.voisins} voisins`);
      for (const [m, liste] of Object.entries(t.masques)) liste.forEach((x, k) => controler(`${terrain}[${m}]#${k + 1}`, x));
    } else {
      if (!t.images) { erreurs.push(`${terrain} : « images » obligatoire hors autotile`); continue; }
      if (t.role === 'stades' && t.images.length < 2) erreurs.push(`${terrain} : au moins 2 stades`);
      t.images.forEach((x, k) => controler(`${terrain}#${k + 1}`, x));
    }
  }
  if (img) {
    if (semi) erreurs.push(`alpha non binaire : ${semi} pixel(s) semi-transparents`);
    if (couleurs.size > atlas.palette.max) erreurs.push(`${couleurs.size} couleurs pour un maximum de ${atlas.palette.max}`);
    const hors = [...couleurs].filter((c) => !pal.has(c));
    if (hors.length) erreurs.push(`${hors.length} couleur(s) hors palette déclarée`);
  }
  infos.push(`tileset ${atlas.tuiles.voisins} voisins : ${Object.keys(atlas.tuiles.terrains).length} terrain(s), ${n} tuile(s) de ${l}×${h}`);
  return { ...res, ok: erreurs.length === 0 };
}

// ---------------------------------------------------------------- corrections sûres
/** Quantification « median cut » des couleurs opaques en `max` couleurs. */
export function medianCut(couleurs, max) {
  let boites = [couleurs.map(rvb)];
  while (boites.length < max) {
    let meilleure = -1, axe = 0, etendue = 0;
    boites.forEach((b, i) => {
      if (b.length < 2) return;
      for (let c = 0; c < 3; c++) {
        const v = b.map((p) => p[c]), e = Math.max(...v) - Math.min(...v);
        if (e > etendue) { etendue = e; meilleure = i; axe = c; }
      }
    });
    if (meilleure < 0) break;
    const b = boites[meilleure].sort((p, q) => p[axe] - q[axe]);
    boites.splice(meilleure, 1, b.slice(0, b.length >> 1), b.slice(b.length >> 1));
  }
  return boites.map((b) => hex(...[0, 1, 2].map((c) => Math.round(b.reduce((s, p) => s + p[c], 0) / b.length))));
}

const plusProche = (palette) => {
  const cache = new Map(), p = palette.map(rvb);
  return (r, g, b) => {
    const k = (r << 16) | (g << 8) | b;
    if (cache.has(k)) return cache.get(k);
    let best = 0, dmin = Infinity;
    p.forEach((c, i) => { const d = (c[0] - r) ** 2 * .3 + (c[1] - g) ** 2 * .59 + (c[2] - b) ** 2 * .11; if (d < dmin) { dmin = d; best = i; } });
    cache.set(k, p[best]);
    return p[best];
  };
};

/** Corrections sûres : alpha binaire, palette, pieds recentrés sur le pivot. Ne modifie pas les entrées. */
export function corrigerAtlas(atlasSrc, imgSrc) {
  const atlas = structuredClone(atlasSrc);
  const img = { ...imgSrc, donnees: Buffer.from(imgSrc.donnees) };
  const journal = [];
  const d = img.donnees;
  // Alpha binaire (seuil 128) ; transparent = (0, 0, 0, 0).
  let n = 0, fond = 0;
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] >= 128 ? 255 : 0;
    if (a !== d[i + 3]) n++;
    else if (a === 0 && (d[i] || d[i + 1] || d[i + 2])) fond++;
    d[i + 3] = a;
    if (!a) d[i] = d[i + 1] = d[i + 2] = 0;
  }
  if (n) journal.push(`alpha binarisé sur ${n} pixel(s) semi-transparents`);
  if (fond) journal.push(`${fond} pixel(s) transparents remis à (0, 0, 0, 0)`);
  // Palette : couleurs hors palette ramenées à la plus proche ; palette recalculée si trop de couleurs.
  const utilisees = new Set();
  for (let i = 0; i < d.length; i += 4) if (d[i + 3]) utilisees.add(hex(d[i], d[i + 1], d[i + 2]));
  let palette = atlas.palette.couleurs.map((c) => c.toLowerCase());
  if (palette.length > atlas.palette.max) {
    palette = medianCut([...utilisees], atlas.palette.max);
    journal.push(`palette recalculée (median cut) en ${palette.length} couleurs`);
  }
  const pal = new Set(palette);
  const hors = [...utilisees].filter((c) => !pal.has(c));
  if (hors.length) {
    // La palette déclarée fait foi : chaque couleur étrangère prend la plus proche (aucune couleur inventée).
    const proche = plusProche(palette);
    for (let i = 0; i < d.length; i += 4) {
      if (!d[i + 3]) continue;
      const [r, g, b] = proche(d[i], d[i + 1], d[i + 2]);
      d[i] = r; d[i + 1] = g; d[i + 2] = b;
    }
    journal.push(`${hors.length} couleur(s) hors palette ramenées à la plus proche`);
  }
  atlas.palette.couleurs = [...new Set(palette)];
  // Pieds sur le pivot : par clip au sol, décalage vertical par image (pieds → pivot.y) et horizontal commun.
  for (const [anim, a] of Object.entries(atlas.animations ?? {})) {
    const auSol = a.au_sol ?? ANIMATIONS[animBase(anim)]?.au_sol ?? true;
    if (!auSol || atlas.type === 'equipement') continue;
    for (const [dir, e] of Object.entries(a.directions)) {
      if (!e.images) continue;
      const rects = e.images.map((_, k) => rectImage(atlas, e, k));
      const ans = rects.map((r) => analyserCadre(img, r));
      if (ans.some((x) => x.vide)) continue;
      const moyX = ans.reduce((s, x) => s + x.pieds.x, 0) / ans.length;
      let dx = Math.round(atlas.pivot.x - moyX);
      // Ne jamais pousser du dessin hors du cadre.
      const minX0 = Math.min(...ans.map((x) => x.boite.x0)), maxX1 = Math.max(...ans.map((x) => x.boite.x1));
      dx = Math.max(-minX0, Math.min(rects[0].l - 1 - maxX1, dx));
      if (Math.abs(dx) <= 1) dx = 0;
      ans.forEach((an, k) => {
        let dy = Math.round(atlas.pivot.y - an.pieds.y);
        dy = Math.max(-an.boite.y0, Math.min(rects[k].h - 1 - an.boite.y1, dy));
        if (!dx && !dy) return;
        decaler(img, rects[k], dx, dy);
        const sq = e.images[k].squelette;
        if (sq) for (const p of Object.values(sq)) { p.x += dx; p.y += dy; }
        journal.push(`${anim}/${dir}#${k + 1} : dessin décalé de (${dx}, ${dy}) px vers le pivot`);
      });
    }
  }
  return { atlas, img, journal };
}

function decaler(img, r, dx, dy) {
  const { largeur, donnees } = img;
  const copie = Buffer.alloc(r.l * r.h * 4);
  for (let y = 0; y < r.h; y++) donnees.copy(copie, y * r.l * 4, ((r.y + y) * largeur + r.x) * 4, ((r.y + y) * largeur + r.x + r.l) * 4);
  for (let y = 0; y < r.h; y++) {
    for (let x = 0; x < r.l; x++) {
      const sx = x - dx, sy = y - dy, o = ((r.y + y) * largeur + r.x + x) * 4;
      if (sx < 0 || sy < 0 || sx >= r.l || sy >= r.h) { donnees.fill(0, o, o + 4); continue; }
      copie.copy(donnees, o, (sy * r.l + sx) * 4, (sy * r.l + sx) * 4 + 4);
    }
  }
}

// ---------------------------------------------------------------- rapport
export function rapport(chemin, res) {
  const out = [`Contrôle ASM v1 : ${chemin}`];
  for (const i of res.infos) out.push(`  · ${i}`);
  for (const e of res.erreurs) out.push(`  ✗ ${e}`);
  for (const a of res.avertissements) out.push(`  ! ${a}`);
  out.push(res.ok ? `RÉSULTAT : CONFORME (${res.avertissements.length} avertissement(s))` : `RÉSULTAT : NON CONFORME (${res.erreurs.length} erreur(s), ${res.avertissements.length} avertissement(s))`);
  return out.join('\n');
}

export function chargerAtlas(chemin) {
  const atlas = JSON.parse(fs.readFileSync(chemin, 'utf8'));
  const png = path.join(path.dirname(chemin), atlas.image ?? '');
  const img = atlas.image && fs.existsSync(png) ? lirePNG(png) : null;
  return { atlas, img, png };
}

function main() {
  const args = process.argv.slice(2);
  const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : d; };
  const drap = (n) => { const i = args.indexOf(n); if (i >= 0) args.splice(i, 1); return i >= 0; };
  const profil = opt('--profil');
  const tolerancePivot = Number(opt('--tolerance-pivot', '2'));
  const sautMax = Number(opt('--saut-max', '0.25'));
  const corriger = drap('--corriger'), surPlace = drap('--sur-place'), json = drap('--json');
  const chemin = args[0];
  if (!chemin) { console.error('Usage : node asm-valider.mjs <atlas.asm.json> [--profil personnage] [--corriger [--sur-place]] [--json]'); process.exit(2); }
  if (profil && !(profil in PROFILS)) { console.error(`profil inconnu : ${profil} (${Object.keys(PROFILS).join(', ')})`); process.exit(2); }
  let { atlas, img, png } = chargerAtlas(chemin);
  if (!img) { console.error(`image introuvable : ${png}`); process.exit(1); }
  const options = { profil, tolerancePivot, sautMax };
  if (corriger) {
    const c = corrigerAtlas(atlas, img);
    let jsonOut = chemin, pngOut = png;
    if (surPlace) { fs.copyFileSync(chemin, chemin + '.bak'); fs.copyFileSync(png, png + '.bak'); }
    else {
      const base = path.join(path.dirname(chemin), `${atlas.id}.corrige`);
      jsonOut = `${base}.asm.json`; pngOut = `${base}.png`;
      c.atlas.image = path.basename(pngOut);
    }
    ecrirePNG(pngOut, c.img);
    fs.writeFileSync(jsonOut, JSON.stringify(c.atlas, null, 1) + '\n');
    console.log(`Corrections (${c.journal.length}) → ${jsonOut}`);
    for (const j of c.journal) console.log(`  ~ ${j}`);
    atlas = c.atlas; img = c.img;
  }
  const res = validerAtlas(atlas, img, options);
  console.log(json ? JSON.stringify(res, null, 1) : rapport(chemin, res));
  process.exit(res.ok ? 0 : 1);
}

if (estPrincipal(import.meta.url)) main();
