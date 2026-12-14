/*
 * @id     staff.recus
 * @do     recevoir_images_humain
 * @role   messagerie
 * @layer  service
 * @human  Staff : images envoyées par l’opérateur à une session (📎, coller, glisser) — signature relue, nom assaini, HEIC converti, rangées dans <dossier>/recus/AAAAMMJJ-hhmmss-<nom> ; copie réduite (≤ 1568 px) pour le modèle, original gardé.
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { normaliserNom } from '../../shared/saisie';
import { lienApercu } from './apercu';
import { confiner } from '../../shared/confinement';

export const TAILLE_MAX_IMAGE = 20 * 1024 * 1024;
export const COTE_MAX_MODELE = 1568;
export const SOUS_DOSSIER_RECUS = 'recus';
export type FormatImage = 'png' | 'jpg' | 'webp' | 'gif' | 'heic';
const MIME: Record<Exclude<FormatImage, 'heic'>, string> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

/** Format réel d'après les premiers octets (jamais d'après le nom ou le type annoncé). */
export function signatureImage(b: Buffer): FormatImage | null {
  if (b.length < 12) return null;
  if (b[0] === 0x89 && b.toString('latin1', 1, 4) === 'PNG') return 'png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'webp';
  if (b.toString('latin1', 0, 4) === 'GIF8') return 'gif';
  if (b.toString('latin1', 4, 8) === 'ftyp' && /^(heic|heix|hevc|hevx|heim|heis|mif1|msf1)$/.test(b.toString('latin1', 8, 12))) return 'heic';
  return null;
}

/** Nom de fichier sûr : base normalisée (minuscules, tirets), sans chemin ni point de tête. */
export function assainirNom(nom: string): string {
  const base = path.basename(String(nom || 'image')).replace(/\.[^.]*$/, '');
  return normaliserNom(base, 50).replace(/^s-(?=\d)/, '') || 'image';
}

/** Horodatage de Paris AAAAMMJJ-hhmmss. */
export function horodatage(d = new Date()): string {
  const f = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).formatToParts(d);
  const v = (t: string) => f.find((x) => x.type === t)?.value ?? '00';
  return `${v('year')}${v('month')}${v('day')}-${v('hour')}${v('minute')}${v('second')}`;
}

const sharp = () => createRequire(import.meta.url)('sharp');

/** HEIC → JPEG : sharp si son libheif le permet, sinon ffmpeg ; sinon erreur lisible. */
async function heicVersJpeg(b: Buffer): Promise<Buffer> {
  try { return await sharp()(b).rotate().jpeg({ quality: 90 }).toBuffer(); } catch { /* HEVC absent de sharp */ }
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'heic-'));
  try {
    fs.writeFileSync(path.join(tmp, 'e.heic'), b);
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', path.join(tmp, 'e.heic'), '-frames:v', '1', path.join(tmp, 's.jpg')], { timeout: 30_000 });
    return fs.readFileSync(path.join(tmp, 's.jpg'));
  } catch { throw new Error('image HEIC illisible sur le serveur : envoie-la en JPEG (réglage « Le plus compatible » de l’appareil photo)'); }
  finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

export interface Recu { nom: string; chemin: string; format: Exclude<FormatImage, 'heic'>; taille: number; apercu: string | null }

/** Enregistre une image reçue dans <dossier>/recus/ (signature relue, 20 Mo au plus, HEIC converti en JPEG). */
export async function enregistrerRecu(dossierSession: string, nom: string, octets: Buffer): Promise<Recu> {
  if (!octets.length) throw new Error('image vide');
  if (octets.length > TAILLE_MAX_IMAGE) throw new Error('image trop lourde : 20 Mo au plus');
  let format = signatureImage(octets);
  if (!format) throw new Error('ce fichier n’est pas une image acceptée (png, jpg, webp, gif, heic)');
  let b = octets;
  if (format === 'heic') { b = await heicVersJpeg(octets); format = 'jpg'; }
  // recus/ confiné par chemins réels : un lien symbolique « recus » posé par un agent ne détourne pas l'écriture.
  const dossier = confiner(dossierSession, SOUS_DOSSIER_RECUS);
  if (fs.existsSync(dossier) && fs.lstatSync(path.join(dossierSession, SOUS_DOSSIER_RECUS)).isSymbolicLink()) throw new Error('dossier recus invalide (lien symbolique)');
  fs.mkdirSync(dossier, { recursive: true });
  let fichier = `${horodatage()}-${assainirNom(nom)}.${format}`;
  for (let i = 2; fs.existsSync(path.join(dossier, fichier)); i++) fichier = `${horodatage()}-${assainirNom(nom)}-${i}.${format}`;
  const chemin = confiner(dossierSession, path.join(SOUS_DOSSIER_RECUS, fichier));
  fs.writeFileSync(chemin, b, { mode: 0o644, flag: 'wx' });
  return { nom: fichier, chemin, format, taille: b.length, apercu: lienApercu(chemin) };
}

/** Chemin d'une image reçue d'après son nom de fichier (pas de chemin, pas de point de tête, signature relue). */
export function cheminRecu(dossierSession: string, nom: string): { chemin: string; format: Exclude<FormatImage, 'heic'> } {
  if (!/^[\w-]+\.(png|jpg|webp|gif)$/.test(nom)) throw new Error('nom d’image invalide');
  const racine = confiner(dossierSession, SOUS_DOSSIER_RECUS);
  let chemin: string;
  try { chemin = confiner(racine, nom); } catch { throw new Error('image hors du dossier recus'); }
  if (path.dirname(chemin) !== racine || fs.lstatSync(chemin).isSymbolicLink()) throw new Error('image hors du dossier recus');
  const tete = Buffer.alloc(16);
  const fd = fs.openSync(chemin, 'r'); fs.readSync(fd, tete, 0, 16, 0); fs.closeSync(fd);
  const format = signatureImage(tete);
  if (!format || format === 'heic') throw new Error('image illisible');
  return { chemin, format };
}
export const mimeDe = (f: Exclude<FormatImage, 'heic'>) => MIME[f];

/** Image prête pour le modèle : réduite sous 1568 px de côté (moins de tokens), en base64 ; copie réduite écrite à côté pour Codex. */
export async function imagePourModele(chemin: string, format: Exclude<FormatImage, 'heic'>): Promise<{ media_type: string; data: string; chemin: string }> {
  const s = sharp();
  const meta = await s(chemin).metadata();
  const grand = Math.max(meta.width ?? 0, meta.height ?? 0) > COTE_MAX_MODELE;
  if (!grand && format !== 'gif') return { media_type: MIME[format], data: fs.readFileSync(chemin).toString('base64'), chemin };
  // GIF : première image en PNG ; les autres formats gardent le leur.
  const sortie = format === 'gif' ? 'png' : format;
  let p = s(chemin, { animated: false }).rotate().resize({ width: COTE_MAX_MODELE, height: COTE_MAX_MODELE, fit: 'inside', withoutEnlargement: true });
  p = sortie === 'jpg' ? p.jpeg({ quality: 85 }) : sortie === 'webp' ? p.webp({ quality: 85 }) : p.png();
  const buf: Buffer = await p.toBuffer();
  const reduit = chemin.replace(/\.(\w+)$/, `-${COTE_MAX_MODELE}.${sortie}`);
  if (!fs.existsSync(reduit)) fs.writeFileSync(reduit, buf, { mode: 0o644 });
  return { media_type: MIME[sortie], data: buf.toString('base64'), chemin: reduit };
}
