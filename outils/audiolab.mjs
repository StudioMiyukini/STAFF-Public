#!/usr/bin/env node
/*
 * @id     staff.outils.audiolab
 * @do     generer_audio_portail_local
 * @role   outil_agent
 * @layer  outil
 * @human  Audio génératif pour les agents (demo-son…) : musique (ACE-Step 1.5) ou effet sonore (Stable Audio Open 1.0)
 *         sur le GPU du serveur, via l'API « applications » de gen.example.org (http://127.0.0.1:3495/api/apps,
 *         refusée depuis Cloudflare), travaux du mode « audio » (priorité 0, après les clients). Jeton lu dans GEN_JETON
 *         (fourni par Staff en secrets_env, jamais lu dans un fichier). Sortie : .ogg (pour le jeu) + .flac + .json.
 *         Effets sonores : mettre « Powered by Stability AI » dans les crédits du jeu (licence Stability AI).
 *
 * Usage : node audiolab.mjs musique "<style, instruments, ambiance>" -o <dossier> [--secondes 30] [--bpm 120]
 *                          [--tonalite "C major"] [--nom theme] [--graine N]
 *         node audiolab.mjs sfx "<description du son>" -o <dossier> [--secondes 2] [--nom piece] [--graine N]
 *         node audiolab.mjs catalogue
 */
import fs from 'node:fs';
import path from 'node:path';

const URL_GEN = process.env.GEN_URL || 'http://127.0.0.1:3495';
const JETON = process.env.GEN_JETON || '';
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args.splice(i, 2)[1] : d; };

const type = args.shift();
const sortie = opt('-o', '.');
const nom = opt('--nom', type === 'sfx' ? 'son' : 'musique');
const secondes = Number(opt('--secondes', type === 'sfx' ? '2' : '30'));
const bpm = Number(opt('--bpm', '120'));
const tonalite = opt('--tonalite', 'C major');
const graine = Number(opt('--graine', '-1'));
const prompt = args.join(' ').trim();

function fin(msg, code = 1) { console.error(msg); process.exit(code); }
if (!JETON) fin('Erreur : GEN_JETON absent (jeton d’application de gen.example.org, à fournir par Staff en secrets_env).');
if (!['musique', 'sfx', 'catalogue'].includes(type)) fin('Usage : node audiolab.mjs musique|sfx "<description>" -o <dossier> [--secondes N] [--bpm N] [--tonalite "C major"] [--nom x] | catalogue');

async function api(methode, chemin, corps) {
  const r = await fetch(URL_GEN + chemin, {
    method: methode,
    headers: { Authorization: `Bearer ${JETON}`, ...(corps ? { 'content-type': 'application/json' } : {}) },
    body: corps ? JSON.stringify(corps) : undefined,
    signal: AbortSignal.timeout(60_000),
  });
  const t = await r.text(); let d; try { d = JSON.parse(t); } catch { d = t; }
  if (!r.ok) fin(`Erreur : portail ${r.status} ${typeof d === 'object' ? d.error ?? JSON.stringify(d) : String(d).slice(0, 200)}`);
  return d;
}

const cat = await api('GET', '/api/apps/catalog');
if (type === 'catalogue') { console.log(JSON.stringify({ gpu: cat.gpu, audio: cat.audio ?? null }, null, 1)); process.exit(0); }
if (!prompt) fin('Erreur : décris la musique ou le son voulu (en anglais de préférence, ex. "chiptune, cheerful farm, loopable").');
if (!cat.gpu?.online) fin('Erreur : le GPU du portail est hors ligne. Réessaie plus tard ou signale `bloque`.');
const op = type === 'sfx' ? 'audio_sfx' : 'audio_musique';
if (!cat.audio?.ops?.includes(op)) fin(`Erreur : ${op} n’est pas disponible sur le GPU pour l’instant (catalogue : ${JSON.stringify(cat.audio ?? null)}).`);

const job = await api('POST', '/api/apps/jobs', {
  folder: 'Studio-Démo',
  job: { mode: 'audio', op, prompt, secondes, seed: graine, nom: nom.replace(/[^\w-]/g, '_').slice(0, 40) || 'son', ...(op === 'audio_musique' ? { bpm, tonalite } : {}) },
});
process.stderr.write(`Audio #${job.id} (${op}, ${secondes} s) en file…\n`);

// Les clients passent avant (priorité 0) : jusqu'à 15 min d'attente.
const limite = Date.now() + 15 * 60_000;
let j = job;
while (!['done', 'error', 'failed', 'cancelled', 'canceled', 'removed'].includes(j.status)) {
  if (Date.now() > limite) fin(`Erreur : audio #${job.id} trop long (15 min). Statut : ${j.status}.`);
  await new Promise((r) => setTimeout(r, 4000));
  j = await api('GET', `/api/apps/jobs/${job.id}`);
}
if (j.status !== 'done') fin(`Erreur : audio #${job.id} ${j.status}${j.error ? ` : ${j.error}` : ''}.`);

const fichiers = (j.files || []).filter((f) => /\.(ogg|flac|json)$/i.test(f.name));
if (!fichiers.some((f) => /\.ogg$/i.test(f.name))) fin(`Erreur : audio #${job.id} terminé sans fichier OGG.`);
fs.mkdirSync(sortie, { recursive: true });
for (const f of fichiers) {
  const r = await fetch(`${URL_GEN}/api/apps/jobs/${job.id}/files/${encodeURIComponent(f.name)}`, { headers: { Authorization: `Bearer ${JETON}` }, signal: AbortSignal.timeout(120_000) });
  if (!r.ok) fin(`Erreur : téléchargement de ${f.name} : ${r.status}`);
  const dest = path.join(sortie, f.name === 'audio.json' ? `${nom}.json` : f.name);
  fs.writeFileSync(dest, Buffer.from(await r.arrayBuffer()));
  console.log(dest);
}
if (op === 'audio_sfx') process.stderr.write('Crédits du jeu : « Powered by Stability AI » (licence Stable Audio Open).\n');
