/*
 * @id     staff.outils.asm_tests
 * @do     tester_asm_valider_convertir
 * @role   test
 * @layer  test
 * @human  Outils ASM : le PNG fait l'aller-retour, le contrôle échoue vraiment sur chaque défaut (schéma, alpha,
 *         couleurs, cadre vide ou hors image, pieds hors pivot, direction manquante, profil, squelette, équipement,
 *         tileset, événements), les corrections sûres rendent l'atlas conforme, la conversion du lot 2 aussi.
 *         Lancer : node --test /opt/staff/app/outils/asm.test.mjs
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import {
  decoderPNG, encoderPNG, imageVide, validerSchema, lireSchema, DIRECTIONS, masquesAttendus, reduireMasque8, squeletteMiroir,
} from './asm-commun.mjs';
import { validerAtlas, corrigerAtlas } from './asm-valider.mjs';
import { convertir, decouperNom, estimerSquelette, evenementsParDefaut } from './asm-convertir.mjs';
import { lirePNG } from './asm-commun.mjs';

const ICI = path.dirname(new URL(import.meta.url).pathname);
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'asm-'));
const LOT2 = '/opt/staff/espace/essais-charsheet/anim/demo/lot2/sprites/demo_sprites.json';

// ---------------------------------------------------------------- fabrique d'atlas synthétique
const SQ = { tete: [8, 3], cou: [8, 6], torse: [8, 8], bassin: [8, 11], epaule_g: [10, 6], epaule_d: [6, 6], main_g: [11, 9], main_d: [5, 9], pied_g: [10, 15], pied_d: [6, 15] };
const squelette = (dx = 0) => Object.fromEntries(Object.entries(SQ).map(([k, [x, y]]) => [k, { x: x + dx, y, a: 0, z: 0 }]));

/** Atlas 16×16 : repos (1 image) et marche (2 images), 8 directions dont W, SW, NW en miroir. */
function fabriquer() {
  const l = 16, h = 16, dessinees = ['S', 'SE', 'E', 'NE', 'N'];
  const lignes = 2 * dessinees.length;
  const img = imageVide(2 * l, lignes * h);
  const animations = {};
  let ligne = 0;
  for (const [anim, n] of [['repos', 1], ['marche', 2]]) {
    const directions = {};
    for (const d of dessinees) {
      const images = [];
      for (let k = 0; k < n; k++) {
        // Corps : rectangle 6×12 posé sur le pivot (8, 16).
        for (let y = 4; y < 16; y++) for (let x = 5; x < 11; x++) {
          const i = (((ligne * h) + y) * img.largeur + k * l + x) * 4;
          img.donnees[i] = y < 8 ? 200 : 90; img.donnees[i + 1] = 60; img.donnees[i + 2] = 40; img.donnees[i + 3] = 255;
        }
        images.push({ squelette: squelette(), ...(anim === 'marche' && k === 0 ? { evenements: ['pas'] } : {}) });
      }
      directions[d] = { ligne, images };
      ligne++;
    }
    directions.W = { miroir_de: 'E' }; directions.SW = { miroir_de: 'SE' }; directions.NW = { miroir_de: 'NE' };
    animations[anim] = { ips: 8, boucle: true, directions };
  }
  const atlas = {
    asm: 1, type: 'personnage', id: 'essai', version: '1.0.0', image: 'essai.png', cadre: { l, h }, pivot: { x: 8, y: 16 },
    echelle: 3, palette: { couleurs: ['#c83c28', '#5a3c28'], max: 4, alpha: 'binaire' }, directions: { nombre: 8, ordre: DIRECTIONS },
    disposition: 'grille', rendu: 'ancrage', animations, provenance: { outil: 'test', licence: 'test', squelette: 'manuel' },
  };
  return { atlas, img };
}
const px = (img, x, y) => (y * img.largeur + x) * 4;
const erreurs = (atlas, img, o) => validerAtlas(atlas, img, o).erreurs.join('\n');

// ---------------------------------------------------------------- PNG et schéma
test('PNG : encodage puis décodage à l\'identique (RGBA, filtres)', () => {
  const img = imageVide(7, 5);
  for (let i = 0; i < img.donnees.length; i++) img.donnees[i] = (i * 37) & 255;
  const d = decoderPNG(encoderPNG(img));
  assert.equal(d.largeur, 7); assert.equal(d.hauteur, 5);
  assert.deepEqual(d.donnees, img.donnees);
});

test('PNG : relit la planche du lot 2 (PIL, filtres variés)', () => {
  const img = lirePNG(LOT2.replace('.json', '.png'));
  assert.equal(img.largeur, 288); assert.equal(img.hauteur, 704);
});

test('schéma : l\'atlas synthétique est conforme ; champs obligatoires et valeurs fausses refusés', () => {
  const { atlas, img } = fabriquer();
  const r = validerAtlas(atlas, img);
  assert.equal(r.ok, true, r.erreurs.join('\n'));
  const faux = { ...structuredClone(atlas), asm: 2, version: 'v1' };
  delete faux.provenance;
  const e = validerSchema(faux, lireSchema()).join('\n');
  assert.match(e, /asm : doit valoir 1/);
  assert.match(e, /provenance/);
  assert.match(e, /version/);
  const t = structuredClone(atlas); t.animations.marche.directions.Q = { miroir_de: 'E' };
  assert.match(erreurs(t, img), /schéma/);
});

// ---------------------------------------------------------------- les contrôles échouent vraiment
test('pixels : alpha non binaire, couleurs hors palette, trop de couleurs, cadre vide, cadre hors image', () => {
  const { atlas, img } = fabriquer();
  img.donnees[px(img, 6, 10) + 3] = 120;
  img.donnees[px(img, 7, 10)] = 1;
  for (let k = 0; k < 6; k++) img.donnees[px(img, 5, 5 + k)] = 10 + k * 20;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) img.donnees[px(img, 16 + x, 16 * 5 + y) + 3] = 0; // marche/S#2 vide
  const e = erreurs(atlas, img);
  assert.match(e, /alpha non binaire/);
  assert.match(e, /hors palette/);
  assert.match(e, /couleurs opaques pour un maximum de 4/);
  assert.match(e, /marche\/S#2 : cadre vide/);
  const a2 = structuredClone(atlas); a2.animations.repos.directions.S.ligne = 40;
  assert.match(erreurs(a2, img), /hors de l'image/);
});

test('pivot : pieds décalés dans une image, saut d\'une image à l\'autre', () => {
  const { atlas, img } = fabriquer();
  // marche/S#2 remontée de 4 px
  const ligne = 5;
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const src = y + 4 < 16 ? px(img, 16 + x, ligne * 16 + y + 4) : -1;
    const d = px(img, 16 + x, ligne * 16 + y);
    for (let c = 0; c < 4; c++) img.donnees[d + c] = src >= 0 ? img.donnees[src + c] : 0;
  }
  const e = erreurs(atlas, img);
  assert.match(e, /marche\/S#2 : pieds à y=12, pivot à y=16/);
  assert.match(e, /marche\/S : les pieds sautent de 4 px/);
});

test('directions et profil : direction absente, miroir vers une direction non dessinée, animations obligatoires', () => {
  const { atlas, img } = fabriquer();
  delete atlas.animations.marche.directions.NW;
  atlas.animations.repos.directions.SW = { miroir_de: 'W' };
  const e = erreurs(atlas, img);
  assert.match(e, /marche : direction NW absente/);
  assert.match(e, /repos\/SW : miroir_de W qui n'a pas d'images/);
  const b = fabriquer(); delete b.atlas.animations.marche;
  assert.match(erreurs(b.atlas, b.img), /animation « marche » obligatoire absente/);
  const c = fabriquer(); c.atlas.type = 'ennemi';
  assert.match(erreurs(c.atlas, c.img), /« attaque » obligatoire[\s\S]*« mort » obligatoire/);
});

test('squelette : point obligatoire absent, point hors du cadre, saut aberrant', () => {
  const { atlas, img } = fabriquer();
  delete atlas.animations.repos.directions.S.images[0].squelette.main_d;
  atlas.animations.repos.directions.E.images[0].squelette.tete.y = -3;
  atlas.animations.marche.directions.N.images[1].squelette = squelette(7);
  const e = erreurs(atlas, img);
  assert.match(e, /repos\/S#1 : point « main_d » absent/);
  assert.match(e, /repos\/E#1 : point « tete » \(8, -3\) hors du cadre/);
  assert.match(e, /marche\/N : le point « \w+ » saute de 7\.0 px/);
  const b = fabriquer(); delete b.atlas.animations.repos.directions.S.images[0].squelette;
  assert.match(erreurs(b.atlas, b.img), /repos\/S#1 : squelette absent/);
  b.atlas.rendu = 'complet';
  assert.match(erreurs(b.atlas, b.img), /« tenue » obligatoire/);
  b.atlas.tenue = 'armure';
  assert.equal(validerAtlas(b.atlas, b.img).ok, true);
});

test('équipement : 5 directions dessinées obligatoires, point d\'attache dans le cadre, emplacement connu', () => {
  const { atlas, img } = fabriquer();
  const eq = { ...atlas, type: 'equipement', emplacement: 'main_d', attache: { x: 8, y: 6 }, animations: { objet: structuredClone(atlas.animations.repos) } };
  delete eq.rendu;
  for (const im of eq.animations.objet.directions.S.images) delete im.squelette;
  assert.equal(validerAtlas(eq, img).ok, true, erreurs(eq, img));
  eq.animations.objet.directions.N = { miroir_de: 'S' };
  eq.attache = { x: 30, y: 6 };
  const e = erreurs(eq, img);
  assert.match(e, /équipement : direction N à dessiner/);
  assert.match(e, /point d'attache \(30, 6\) hors du cadre/);
  eq.emplacement = 'nez';
  assert.match(erreurs(eq, img), /emplacement/);
});

test('événements : attaque sans « impact » refusée pour un ennemi, signalée pour un personnage', () => {
  const { atlas, img } = fabriquer();
  atlas.animations.attaque = structuredClone(atlas.animations.repos);
  atlas.animations.attaque.boucle = false;
  assert.match(validerAtlas(atlas, img).avertissements.join('\n'), /attaque : aucun événement « impact »/);
  atlas.type = 'ennemi'; delete atlas.rendu;
  atlas.animations.mort = structuredClone(atlas.animations.attaque);
  assert.match(erreurs(atlas, img), /attaque : aucun événement « impact »/);
  atlas.animations.attaque.directions.S.images[0].evenements = ['impact', 'son:coup', 'fx:eclat'];
  assert.doesNotMatch(erreurs(atlas, img), /impact/);
});

test('tours : niveaux déclarés, « repos@n » obligatoire pour chaque niveau', () => {
  const { atlas, img } = fabriquer();
  atlas.type = 'batiment'; delete atlas.rendu; atlas.niveaux = 2;
  assert.match(erreurs(atlas, img), /« repos@2 » obligatoire absente/);
  atlas.animations['repos@2'] = structuredClone(atlas.animations.repos);
  atlas.animations['repos@3'] = structuredClone(atlas.animations.repos);
  assert.match(erreurs(atlas, img), /niveau 3 au-delà de niveaux=2/);
});

test('tilesets : 16 masques en 4 voisins, 47 en 8 voisins, masque manquant ou impossible refusé', () => {
  assert.equal(masquesAttendus(4).length, 16);
  assert.equal(masquesAttendus(8).length, 47);
  assert.equal(reduireMasque8(255), 255);
  const img = imageVide(16 * 16, 8);
  img.donnees.fill(255);
  const masques = Object.fromEntries(masquesAttendus(4).map((m) => [m, [{ x: m * 16, y: 0 }]]));
  const t = {
    asm: 1, type: 'tuiles', id: 'sol', version: '1.0.0', image: 'sol.png', cadre: { l: 16, h: 8 },
    palette: { couleurs: ['#ffffff'], max: 4, alpha: 'binaire' }, tuiles: { voisins: 4, terrains: { sol: { autotile: true, masques } } },
    provenance: { outil: 't', licence: 't' },
  };
  assert.equal(validerAtlas(t, img).ok, true, erreurs(t, img));
  delete t.tuiles.terrains.sol.masques[7];
  t.tuiles.terrains.sol.masques[16] = [{ x: 0, y: 0 }];
  const e = erreurs(t, img);
  assert.match(e, /1 masque\(s\) manquant\(s\) sur 16 \(7\)/);
  assert.match(e, /masque 16 impossible/);
});

// ---------------------------------------------------------------- corrections sûres
test('--corriger : alpha binarisé, couleurs ramenées à la palette, pieds recentrés, squelette suivi', () => {
  const { atlas, img } = fabriquer();
  img.donnees[px(img, 6, 10) + 3] = 200;
  img.donnees[px(img, 7, 10)] = 205;
  // repos/E (ligne 2) remonté de 3 px
  for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
    const src = y + 3 < 16 ? px(img, x, 2 * 16 + y + 3) : -1, d = px(img, x, 2 * 16 + y);
    for (let c = 0; c < 4; c++) img.donnees[d + c] = src >= 0 ? img.donnees[src + c] : 0;
  }
  for (const p of Object.values(atlas.animations.repos.directions.E.images[0].squelette)) p.y -= 3; // il suit le dessin
  assert.equal(validerAtlas(atlas, img).ok, false);
  const c = corrigerAtlas(atlas, img);
  const r = validerAtlas(c.atlas, c.img);
  assert.equal(r.ok, true, r.erreurs.join('\n'));
  assert.ok(c.journal.some((j) => /repos\/E#1 : dessin décalé de \(0, 3\)/.test(j)));
  assert.equal(c.atlas.animations.repos.directions.E.images[0].squelette.tete.y, 3);
  assert.equal(validerAtlas(atlas, img).ok, false, 'l\'original n\'est pas modifié');
});

test('CLI : code de sortie 1 sur un atlas non conforme, 0 une fois corrigé', () => {
  const { atlas, img } = fabriquer();
  img.donnees[px(img, 6, 10) + 3] = 100;
  fs.writeFileSync(path.join(tmp, 'essai.png'), encoderPNG(img));
  fs.writeFileSync(path.join(tmp, 'essai.asm.json'), JSON.stringify(atlas));
  const cli = (...a) => spawnSync(process.execPath, [path.join(ICI, 'asm-valider.mjs'), ...a], { encoding: 'utf8' });
  const ko = cli(path.join(tmp, 'essai.asm.json'));
  assert.equal(ko.status, 1);
  assert.match(ko.stdout, /NON CONFORME/);
  const ok = cli(path.join(tmp, 'essai.asm.json'), '--corriger');
  assert.equal(ok.status, 0, ok.stdout);
  assert.ok(fs.existsSync(path.join(tmp, 'essai.corrige.asm.json')));
});

// ---------------------------------------------------------------- conversion
test('conversion : noms et directions, événements par défaut', () => {
  assert.deepEqual(decouperNom('marche_sud_est'), { anim: 'marche', dir: 'SE' });
  assert.deepEqual(decouperNom('repos_nord'), { anim: 'repos', dir: 'N' });
  assert.deepEqual(decouperNom('creuser'), { anim: 'creuser', dir: null });
  assert.equal(evenementsParDefaut('attaque', 3, 6), 'impact');
  assert.equal(evenementsParDefaut('marche', 3, 6), 'pas');
  assert.equal(evenementsParDefaut('mort', 5, 6), 'fin');
});

test('conversion du lot 2 : le contrôle trouve les pieds trop hauts des diagonales, la correction les recale', () => {
  const src = JSON.parse(fs.readFileSync(LOT2, 'utf8'));
  const img = lirePNG(LOT2.replace('.json', '.png'));
  const { atlas, journal } = convertir(src, img, { id: 'demo', squelette: 'heuristique' });
  assert.equal(atlas.disposition, 'grille');
  assert.deepEqual(atlas.animations.marche.directions.SE, { repli_de: 'E' });
  assert.ok(journal.some((j) => /repli sur E/.test(j)));
  const avant = validerAtlas(atlas, img);
  assert.equal(avant.ok, false);
  assert.match(avant.erreurs.join('\n'), /repos\/SE#1 : pieds à y=56, pivot à y=62/);
  const c = corrigerAtlas(atlas, img);
  const apres = validerAtlas(c.atlas, c.img, { profil: 'personnage' });
  assert.equal(apres.ok, true, apres.erreurs.join('\n'));
  assert.equal(atlas.provenance.squelette, 'estimation');
});

test('squelette estimé : points obligatoires présents, main droite du bon côté selon la direction', () => {
  const { img } = fabriquer();
  const r = { x: 0, y: 0, l: 16, h: 16 };
  const s = estimerSquelette(img, r, 'S'), n = estimerSquelette(img, r, 'N');
  for (const p of ['tete', 'cou', 'torse', 'bassin', 'main_d', 'main_g', 'pied_d', 'pied_g']) assert.ok(s[p], p);
  assert.ok(s.main_d.x < s.main_g.x, 'de face, la main droite est à gauche de l\'image');
  assert.ok(n.main_d.x > n.main_g.x, 'de dos, à droite');
  assert.ok(n.dos.z > 0 && s.dos.z < 0, 'le dos est devant vu de dos');
  const m = squeletteMiroir(estimerSquelette(img, r, 'E'), 16);
  assert.equal(m.main_d.z, -1, 'miroir de E : la main droite passe derrière (W)');
});

test('exemples livrés : tous conformes', () => {
  const dossier = '/opt/staff/espace/bibliotheque/sprites/exemples';
  for (const f of fs.readdirSync(dossier).filter((x) => x.endsWith('.asm.json'))) {
    const atlas = JSON.parse(fs.readFileSync(path.join(dossier, f), 'utf8'));
    const img = lirePNG(path.join(dossier, atlas.image));
    const r = validerAtlas(atlas, img);
    assert.equal(r.ok, true, `${f} :\n${r.erreurs.join('\n')}`);
  }
});
