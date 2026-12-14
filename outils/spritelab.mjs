#!/usr/bin/env node
/*
 * @id     staff.outils.spritelab
 * @do     piloter_atelier_sprites_gen
 * @role   outil_agent
 * @layer  outil
 * @human  « PixelLab maison » pour les agents de Staff : pilote l'atelier sprites de gen.example.org (travaux
 *         « sprite » de la file du GPU, API /api/apps en local 127.0.0.1:3495, refusée depuis Cloudflare). Jeton lu
 *         dans GEN_JETON (fourni par Staff en secrets_env, jamais lu dans un fichier). Crédits, filtre de contenu et
 *         conservation du compte rattaché (« Agents Staff ») s'appliquent. Plafond de crédits par exécution, réessai
 *         automatique (file pleine, échec), sorties téléchargées dans le dossier demandé, export ASM v1 (asm-convertir
 *         puis asm-valider) pour le pipeline « complet ». Aide : node spritelab.mjs --aide
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ICI = path.dirname(fileURLToPath(import.meta.url));
const URL_GEN = process.env.GEN_URL || 'http://127.0.0.1:3495';
const JETON = process.env.GEN_JETON || '';

const AIDE = `spritelab — atelier sprites de gen.example.org (« PixelLab maison »), pour les agents de Staff

Jeton : variable GEN_JETON (jeton d'application « staff-agents », fourni par Staff en secrets_env).
Toutes les générations passent par la file du GPU du portail (après les clients), avec crédits et filtre de contenu.

USAGE
  node spritelab.mjs <commande> [options]

COMMANDES
  catalogue                      opérations disponibles sur le GPU, crédits restants
  personnage   --description "…" [--source fiche.png] [--direction sud]
                                 personnage de base sur canevas 2:3, fond transparent
  rotations    --source fiche.png | --job N[:fichier]  [--directions 8|4] [--methode separe|grille]
                                 4 ou 8 directions (toujours depuis la source ; ouest = miroir de l'est)
  animer       --job N[:fichier] | --source vue.png  --action marche|course|repos|saut|attaque|travail|mort
               [--direction est] [--images 4..16] [--guidage squelette|texte] [--morpho chibi|standard]
               [--moteur klein|controlnet] [--poses "pose 1|pose 2|…"] [--figer "0=N:f_01.png,3=N:f_04.png"]
               [--premiere source]   une image par pose, guidée par un squelette OpenPose dessiné par le portail
  tenue        --job N | --source  --emplacement tete|torse|jambes|pieds|main  --tenue "…"
                                 retouche localisée (rendu « complet » : ce qui change la silhouette)
  equipement   --objet "petite pelle en bois" [--emplacement main|tete|dos|torse|pieds|taille] [--source perso.png]
                                 objet seul, 5 directions dessinées + 3 miroirs, point d'attache (ASM « equipement »)
  pixeliser    --entrees "N,N:nom,N:nom:fps" [--taille 48x64] [--couleurs 24] [--palette "#000000,#ffffff,…"]
               [--contour] [--reduction voisin|moyenne] [--nom demo]
                                 réduction, palette commune, sprite sheet + atlas JSON (squelettes exportés)
  tuiles       [--tuiles "terre,sillons,culture_1,culture_2,culture_3,culture_4,chemin,herbe"] [--taille-tuile 32]
  icones       --icones "pomme de terre,arrosoir,pièce d'or" [--taille-icone 32] [--contour]
  portrait     --description "…" | --job N  [--expressions "neutre,joie,colere"] [--taille-portrait 96]
  batiment     --description "tour de défense en bois" [--niveaux 3]
  ennemi       --description "un doryphore rayé jaune et noir" [--directions "sud,est,nord"]
               [--animations "marche,attaque,mort"] [--taille 48x48] [--id doryphore]
                                 personnage → vues → animations → pixelisation → atlas (pipeline)
  complet      --source fiche.png --id demo [--animations "marche:sud,marche:est,repos:sud,saut:est"]
               [--directions 8] [--taille 48x64] [--couleurs 24] [--morpho chibi|standard] [--description "…"]
                                 fiche → 8 directions → animations → pixelisation → sprite sheets + ASM v1 validé
  statut N                       état d'un travail
  recuperer N -o dossier         télécharge les fichiers d'un travail terminé
  annuler N                      annule un travail en file (crédits rendus) ou en cours

OPTIONS COMMUNES
  -o <dossier>        dossier de sortie (défaut : .)            --graine N    graine fixe (défaut : au hasard)
  --plafond N         crédits max pour cette exécution (défaut 200) ; au-delà, l'outil s'arrête avant d'envoyer
  --essais N          essais par travail en cas d'échec (défaut 2)    --attente MIN  attente max par travail (30)
  --gpu ID            carte graphique (défaut : automatique)     --json   résumé JSON sur la sortie standard

BARÈME (crédits)
  personnage 1 · rotations 3 (4 dir. : 2, grille : 1) · animation 1 par 2 images (min. 2) · tenue 1 · équipement 2
  tuiles 1 par tuile · icônes 1 par 2 · portrait 1 par expression · bâtiment 1 par niveau · pixeliser 0

CONSEILS
  - Animer depuis la vue de la bonne direction (sortie de « rotations ») : --job <rotations>:dir_est.png
  - Guidage « squelette » (défaut) : direction tenue ; « texte » : poses plus variées mais le regard peut s'inverser.
  - Humanoïdes : --morpho standard ; créatures rondes (demo) : chibi ; vermine à pattes : --guidage texte.
  - --moteur controlnet (ControlNet OpenPose SDXL + IP-Adapter) : expérimental, cadrage encore mauvais.
  - Personnages ORIGINAUX seulement : aucun nom de jeu ou de personnage existant dans les descriptions.
`;

// ---------------------------------------------------------------- arguments
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : d; };
const drapeau = (n) => { const i = args.indexOf(n); if (i >= 0) args.splice(i, 1); return i >= 0; };
if (!args.length || drapeau('--aide') || drapeau('-h') || drapeau('--help')) { console.log(AIDE); process.exit(0); }

function fin(msg, code = 1) { console.error(msg); process.exit(code); }
const commande = args.shift();
const SORTIE = path.resolve(opt('-o', '.'));
const GRAINE = Number(opt('--graine', '-1'));
const PLAFOND = Number(opt('--plafond', '200'));
const ESSAIS = Math.max(1, Number(opt('--essais', '2')));
const ATTENTE = Number(opt('--attente', '30')) * 60_000;
const GPU = opt('--gpu', '');
const JSON_OUT = drapeau('--json');
const DOSSIER = opt('--dossier-galerie', 'Atelier sprites');
let depense = 0;
const journal = [];
const log = (m) => { process.stderr.write(m + '\n'); journal.push(`${new Date().toISOString().slice(11, 19)} ${m}`); };

if (!JETON) fin('Erreur : GEN_JETON absent (jeton d’application « staff-agents » de gen.example.org, à fournir par Staff en secrets_env).');

// ---------------------------------------------------------------- API
const pause = (ms) => new Promise((r) => setTimeout(r, ms));
/** Appel au portail ; réessaie sur file pleine (503), trop de travaux actifs (429) ou réseau coupé. */
async function api(methode, chemin, corps, { essais = 8 } = {}) {
  for (let k = 1; ; k++) {
    let r;
    try {
      r = await fetch(URL_GEN + chemin, {
        method: methode,
        headers: { Authorization: `Bearer ${JETON}`, ...(corps ? { 'content-type': 'application/json' } : {}) },
        body: corps ? JSON.stringify(corps) : undefined, signal: AbortSignal.timeout(120_000),
      });
    } catch (e) {
      if (k >= essais) fin(`Erreur : portail injoignable (${e.message}).`);
      await pause(Math.min(60_000, 3000 * 2 ** k)); continue;
    }
    const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; }
    if (r.ok) return d;
    const msg = typeof d === 'object' ? d.error ?? JSON.stringify(d) : String(d).slice(0, 200);
    if ([429, 502, 503, 504].includes(r.status) && k < essais) {
      log(`  portail ${r.status} (${msg}) : nouvel essai dans ${Math.min(60, 5 * 2 ** (k - 1))} s`);
      await pause(Math.min(60_000, 5000 * 2 ** (k - 1))); continue;
    }
    fin(`Erreur : portail ${r.status} ${msg}`);
  }
}

/** Barème local (même règle que sprites-lib.ts) : le plafond est vérifié AVANT l'envoi. */
function cout(j) {
  switch (j.op) {
    case 'sprite_personnage': case 'sprite_tenue': return 1;
    case 'sprite_equipement': return 2;
    case 'sprite_rotations': return j.methode === 'grille' ? 1 : j.directions === 4 ? 2 : 3;
    case 'sprite_animation': return Math.max(2, Math.ceil((j.images ?? 8) / 2));
    case 'sprite_tuiles': return (j.tuiles ?? []).length || 8;
    case 'sprite_icone': return Math.max(1, Math.ceil((j.icones ?? []).length / 2));
    case 'sprite_portrait': return (j.expressions ?? ['neutre']).length;
    case 'sprite_batiment': return j.niveaux ?? 3;
    default: return 0;
  }
}

const FINIS = ['done', 'failed', 'canceled', 'expired', 'deleted', 'removed'];
/** Envoie un travail sprite, attend la fin, réessaie en cas d'échec. Renvoie le travail terminé. */
async function travail(job, etiquette) {
  const j0 = { mode: 'sprite', seed: GRAINE, ...(GPU ? { gpu: GPU } : {}), ...job };
  for (let essai = 1; essai <= ESSAIS; essai++) {
    const c = cout(j0);
    if (depense + c > PLAFOND) fin(`Erreur : plafond de ${PLAFOND} crédits atteint (${depense} dépensés, ${etiquette} en coûterait ${c}). Relance avec --plafond plus haut.`);
    let j = await api('POST', '/api/apps/jobs', { job: j0, folder: DOSSIER });
    depense += j.cost ?? c;
    log(`${etiquette} : travail #${j.id} en file (${j.cost ?? c} crédit(s), ${depense}/${PLAFOND})`);
    const limite = Date.now() + ATTENTE;
    let dernier = '';
    while (!FINIS.includes(j.status)) {
      if (Date.now() > limite) fin(`Erreur : #${j.id} (${etiquette}) dépasse ${ATTENTE / 60000} min, statut ${j.status}. Suivi : node spritelab.mjs statut ${j.id}`);
      await pause(3000);
      j = await api('GET', `/api/apps/jobs/${j.id}`);
      const p = j.status === 'queued' ? 'en file' : j.progress || j.status;
      if (p !== dernier) { log(`  #${j.id} ${p}`); dernier = p; }
    }
    if (j.status === 'done') return j;
    log(`${etiquette} : #${j.id} ${j.status}${j.error ? ` (${j.error})` : ''}${essai < ESSAIS ? ' — nouvel essai' : ''}`);
    if (j.status === 'failed') depense -= j.cost ?? 0; // échec remboursé par le portail
  }
  fin(`Erreur : ${etiquette} a échoué ${ESSAIS} fois.`);
}

/** Télécharge les fichiers d'un travail (sans les vignettes) dans `dossier`. */
async function telecharger(j, dossier, filtre = () => true) {
  fs.mkdirSync(dossier, { recursive: true });
  const out = [];
  for (const f of (j.files || []).filter((x) => !x.name.endsWith('.thumb.jpg') && filtre(x.name))) {
    for (let k = 1; ; k++) {
      const r = await fetch(`${URL_GEN}/api/apps/jobs/${j.id}/files/${encodeURIComponent(f.name)}`, { headers: { Authorization: `Bearer ${JETON}` }, signal: AbortSignal.timeout(120_000) }).catch((e) => ({ ok: false, status: e.message }));
      if (r.ok) { const p = path.join(dossier, f.name); fs.writeFileSync(p, Buffer.from(await r.arrayBuffer())); out.push(p); break; }
      if (k >= 3) fin(`Erreur : téléchargement de ${f.name} (#${j.id}) : ${r.status}`);
      await pause(2000 * k);
    }
  }
  return out;
}

const envoyes = new Map();
/** Image locale → image de départ du portail (une seule fois par fichier). */
async function envoyer(fichier) {
  const abs = path.resolve(fichier);
  if (envoyes.has(abs)) return envoyes.get(abs);
  if (!fs.existsSync(abs)) fin(`Erreur : image introuvable : ${fichier}`);
  const r = await api('POST', '/api/apps/sources', { image: fs.readFileSync(abs).toString('base64') });
  log(`image envoyée : ${path.basename(abs)} (${r.width}×${r.height})`);
  envoyes.set(abs, r.id);
  return r.id;
}
/** --source fichier ou --job N[:fichier] → champs source / source_job du travail. */
async function sourceDe(src, jobRef) {
  if (src) return { source: await envoyer(src) };
  if (jobRef) { const [n, f] = String(jobRef).split(':'); return { source_job: { job: Number(n), ...(f ? { file: f } : {}) } }; }
  return {};
}
const liste = (s) => (s ? String(s).split(',').map((x) => x.trim()).filter(Boolean) : undefined);
const taille = (s, d) => { const m = /^(\d+)x(\d+)$/.exec(s || d); return m ? [Number(m[1]), Number(m[2])] : fin(`Erreur : taille « ${s} » (forme 48x64).`); };
const resume = (o) => { if (JSON_OUT) console.log(JSON.stringify({ ...o, credits: depense }, null, 1)); else for (const p of o.fichiers ?? []) console.log(p); };
const IMAGES = { marche: 8, course: 8, repos: 4, saut: 7, attaque: 6, travail: 6, mort: 6 };

/** Petite file : au plus `n` travaux à la fois (le portail en accepte 3 actifs par compte). */
async function enParallele(taches, n = 2) {
  const res = new Array(taches.length); let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, taches.length) }, async () => { while (i < taches.length) { const k = i++; res[k] = await taches[k](); } }));
  return res;
}

/** Atlas de l'Atelier → ASM v1 (asm-convertir), puis contrôle (asm-valider). */
function versASM(atlasJson, id, nom, morpho, dossier) {
  const conv = path.join(ICI, 'asm-convertir.mjs');
  if (!fs.existsSync(conv)) { log('asm-convertir.mjs absent : atlas laissé au format de l’Atelier'); return null; }
  const r = spawnSync(process.execPath, [conv, atlasJson, '--id', id, '--sortie', dossier, '--squelette', 'heuristique', '--morpho', morpho,
    ...(nom ? ['--nom', nom] : []), '--outil', 'gen.example.org atelier sprites (FLUX.2 klein, squelettes OpenPose)', '--corriger'], { encoding: 'utf8' });
  const sortie = `${r.stdout || ''}${r.stderr || ''}`.trim();
  fs.writeFileSync(path.join(dossier, 'asm-rapport.txt'), sortie + '\n');
  log(`ASM v1 : ${r.status === 0 ? 'conforme' : 'NON conforme (voir asm-rapport.txt)'}`);
  return { ok: r.status === 0, rapport: path.join(dossier, 'asm-rapport.txt'), atlas: path.join(dossier, `${id}.asm.json`) };
}

/** Pixelise les créations données et télécharge la feuille, l'atlas, la planche et les GIF. */
async function pixeliser(entrees, o, dossier) {
  const [l, h] = taille(o.taille, '48x64');
  const j = await travail({
    op: 'sprite_pixeliser', entrees, largeur: l, hauteur: h, couleurs: Number(o.couleurs ?? 24), contour: !!o.contour,
    reduction: o.reduction ?? 'voisin', nom: o.nom ?? 'sprites', ...(o.palette ? { palette: liste(o.palette) } : {}),
  }, 'pixelisation');
  const fichiers = await telecharger(j, dossier);
  return { job: j, fichiers, atlas: fichiers.find((f) => f.endsWith(`${o.nom ?? 'sprites'}.json`)) };
}

// ---------------------------------------------------------------- commandes
async function main() {
  if (commande === 'catalogue') {
    const c = await api('GET', '/api/apps/catalog');
    console.log(JSON.stringify({ gpus: c.gpus?.map((g) => ({ id: g.id, label: g.label, online: g.online, queued: g.queued })), sprites: c.sprites, credits: c.balance }, null, 1));
    return;
  }
  if (commande === 'recuperer') {
    const n = Number(args[0]); if (!n) fin('Usage : node spritelab.mjs recuperer <numéro> -o <dossier>');
    const j = await api('GET', `/api/apps/jobs/${n}`);
    if (j.status !== 'done') fin(`Erreur : #${n} n’est pas terminé (${j.status}).`);
    return resume({ job: n, fichiers: await telecharger(j, SORTIE) });
  }
  if (commande === 'statut' || commande === 'annuler') {
    const n = Number(args[0]); if (!n) fin(`Usage : node spritelab.mjs ${commande} <numéro>`);
    const j = commande === 'statut' ? await api('GET', `/api/apps/jobs/${n}`) : await api('POST', `/api/apps/jobs/${n}/cancel`);
    console.log(JSON.stringify({ id: j.id, status: j.status, progress: j.progress, error: j.error, op: j.op, files: (j.files || []).map((f) => f.name) }, null, 1));
    return;
  }
  const description = opt('--description', '');
  const src = opt('--source', '') || opt('--fiche', '');
  const jobRef = opt('--job', '');

  if (commande === 'personnage') {
    const j = await travail({ op: 'sprite_personnage', description, direction: opt('--direction', 'sud'), ...(await sourceDe(src, jobRef)) }, 'personnage');
    return resume({ job: j.id, fichiers: await telecharger(j, SORTIE) });
  }
  if (commande === 'rotations') {
    const j = await travail({ op: 'sprite_rotations', description, directions: Number(opt('--directions', '8')), methode: opt('--methode', 'separe'), ...(await sourceDe(src, jobRef)) }, 'rotations');
    return resume({ job: j.id, fichiers: await telecharger(j, SORTIE) });
  }
  if (commande === 'animer') {
    const action = opt('--action', 'marche');
    const figer = liste(opt('--figer', ''))?.map((x) => { const [i, ref] = x.split('='); const [n, f] = ref.split(':'); return { index: Number(i), job: Number(n), file: f }; });
    const job = {
      op: 'sprite_animation', description, action, direction: opt('--direction', 'est'), images: Number(opt('--images', String(IMAGES[action] ?? 8))),
      guidage: opt('--guidage', 'squelette'), morpho: opt('--morpho', 'chibi'), moteur: opt('--moteur', 'klein'), premiere: opt('--premiere', 'generer'),
      ...(opt('--poses', '') ? { poses: opt('--poses').split('|').map((s) => s.trim()) } : {}), ...(figer ? { figees: figer } : {}),
      ...(await sourceDe(src, jobRef)),
    };
    const j = await travail(job, `animation ${action} ${job.direction}`);
    return resume({ job: j.id, fichiers: await telecharger(j, SORTIE) });
  }
  if (commande === 'tenue') {
    const j = await travail({ op: 'sprite_tenue', emplacement: opt('--emplacement', 'torse'), tenue: opt('--tenue', ''), ...(await sourceDe(src, jobRef)) }, 'tenue');
    return resume({ job: j.id, fichiers: await telecharger(j, SORTIE) });
  }
  if (commande === 'equipement') {
    const j = await travail({ op: 'sprite_equipement', objet: opt('--objet', description), emplacement: opt('--emplacement', 'main'), ...(await sourceDe(src, jobRef)) }, 'équipement');
    return resume({ job: j.id, fichiers: await telecharger(j, SORTIE) });
  }
  if (commande === 'tuiles') {
    const j = await travail({ op: 'sprite_tuiles', description, tuiles: liste(opt('--tuiles', '')) ?? undefined, taille_tuile: Number(opt('--taille-tuile', '32')), couleurs: Number(opt('--couleurs', '24')) }, 'tuiles');
    return resume({ job: j.id, fichiers: await telecharger(j, SORTIE) });
  }
  if (commande === 'icones') {
    const icones = liste(opt('--icones', '')); if (!icones) fin('Erreur : --icones "objet 1,objet 2,…"');
    const j = await travail({ op: 'sprite_icone', description, icones, taille_icone: Number(opt('--taille-icone', '32')), couleurs: Number(opt('--couleurs', '32')), contour: drapeau('--contour') }, 'icônes');
    return resume({ job: j.id, fichiers: await telecharger(j, SORTIE) });
  }
  if (commande === 'portrait') {
    const j = await travail({ op: 'sprite_portrait', description, expressions: liste(opt('--expressions', 'neutre')), taille_portrait: Number(opt('--taille-portrait', '0')), ...(await sourceDe(src, jobRef)) }, 'portrait');
    return resume({ job: j.id, fichiers: await telecharger(j, SORTIE) });
  }
  if (commande === 'batiment') {
    const j = await travail({ op: 'sprite_batiment', description, niveaux: Number(opt('--niveaux', '3')), ...(await sourceDe(src, jobRef)) }, 'bâtiment');
    return resume({ job: j.id, fichiers: await telecharger(j, SORTIE) });
  }
  if (commande === 'pixeliser') {
    const entrees = liste(opt('--entrees', ''))?.map((e) => { const [n, nom, fps] = e.split(':'); return { job: Number(n), ...(nom ? { nom } : {}), ...(fps ? { fps: Number(fps) } : {}) }; });
    if (!entrees) fin('Erreur : --entrees "N,N:nom,…" (numéros des créations à pixeliser)');
    const r = await pixeliser(entrees, { taille: opt('--taille', '48x64'), couleurs: opt('--couleurs', '24'), palette: opt('--palette', ''), contour: drapeau('--contour'), reduction: opt('--reduction', 'voisin'), nom: opt('--nom', 'sprites') }, SORTIE);
    return resume({ job: r.job.id, fichiers: r.fichiers });
  }
  if (commande === 'complet' || commande === 'ennemi') {
    const id = opt('--id', commande === 'ennemi' ? 'ennemi' : 'personnage');
    const morpho = opt('--morpho', 'chibi');
    const ennemi = commande === 'ennemi';
    const nbDirs = Number(opt('--directions', ennemi ? '4' : '8'));
    const pix = { taille: opt('--taille', ennemi ? '48x48' : '48x64'), couleurs: opt('--couleurs', '24'), palette: opt('--palette', ''), contour: drapeau('--contour'), reduction: opt('--reduction', 'voisin'), nom: id };
    const guidage = opt('--guidage', ennemi ? 'texte' : 'squelette');
    const anims = ennemi
      ? (liste(opt('--animations', 'marche,attaque,mort')) ?? []).flatMap((a) => ['sud', 'est', 'nord'].map((d) => `${a}:${d}`))
      : liste(opt('--animations', 'marche:sud,marche:est,repos:sud,saut:est'));
    const etapes = path.join(SORTIE, 'etapes');
    fs.mkdirSync(etapes, { recursive: true });
    // 1. Fiche (ou personnage décrit, pour un ennemi sans fiche).
    let base;
    if (src || jobRef) base = await sourceDe(src, jobRef);
    else if (ennemi || description) {
      const p = await travail({ op: 'sprite_personnage', description, direction: 'sud' }, 'personnage');
      await telecharger(p, path.join(etapes, 'personnage'));
      base = { source_job: { job: p.id, file: 'personnage.png' } };
    } else fin('Erreur : --source fiche.png (ou --description pour partir de zéro).');
    // 2. Directions (toujours depuis la fiche).
    const rot = await travail({ op: 'sprite_rotations', description, directions: nbDirs === 4 ? 4 : 8, ...base }, `${nbDirs} directions`);
    await telecharger(rot, path.join(etapes, 'directions'));
    // 3. Animations, chacune depuis la vue de sa direction (2 à la fois).
    const faites = await enParallele(anims.map((a) => async () => {
      const [action, dir] = a.split(':');
      const j = await travail({ op: 'sprite_animation', description, action, direction: dir || 'sud', images: IMAGES[action] ?? 8, guidage, morpho,
        source_job: { job: rot.id, file: `dir_${dir || 'sud'}.png` } }, `animation ${action} ${dir}`);
      await telecharger(j, path.join(etapes, `${action}_${dir}`));
      return { action, dir, job: j };
    }));
    // 4. Pixelisation : directions sans animation de repos = vues fixes « repos_<dir> », puis les animations.
    const reposAnimes = new Set(faites.filter((f) => f.action === 'repos').map((f) => f.dir));
    const dirs = nbDirs === 4 ? ['sud', 'est', 'nord', 'ouest'] : ['sud', 'sud_est', 'est', 'nord_est', 'nord', 'nord_ouest', 'ouest', 'sud_ouest'];
    const entrees = [
      ...dirs.filter((d) => !reposAnimes.has(d)).map((d) => ({ job: rot.id, nom: `repos_${d}`, fichiers: [`dir_${d}.png`], fps: 1 })),
      ...faites.map((f) => ({ job: f.job.id, nom: `${f.action}_${f.dir}` })),
    ];
    const px = await pixeliser(entrees, pix, SORTIE);
    // 5. ASM v1 + contrôle.
    const asm = px.atlas ? versASM(px.atlas, id, opt('--nom', ''), morpho, path.join(SORTIE, 'asm')) : null;
    fs.writeFileSync(path.join(SORTIE, 'journal.txt'), journal.join('\n') + `\ncrédits dépensés : ${depense}\n`);
    return resume({ travaux: { directions: rot.id, animations: faites.map((f) => ({ [`${f.action}_${f.dir}`]: f.job.id })), pixelisation: px.job.id }, fichiers: px.fichiers, asm });
  }
  fin(`Commande inconnue : ${commande}. Aide : node spritelab.mjs --aide`);
}

main().catch((e) => fin(`Erreur : ${e.stack || e.message}`));
