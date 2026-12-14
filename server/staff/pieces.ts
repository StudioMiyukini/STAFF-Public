/*
 * @id     staff.pieces
 * @do     joindre_fichiers_et_captures
 * @role   messagerie
 * @layer  service
 * @human  Staff : fichiers montrés à l’opérateur (eq montrer, [[voir:…]], eq capture) sous forme de CHEMINS RÉSEAU (Samba via Tailscale) — contrôles de chemin et de secrets, captures Playwright limitées aux adresses publiques ; aucun fichier hébergé par le hub.
 */
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import net from 'node:net';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ipaddr from 'ipaddr.js';
import { sqlRaw } from '../db/client';
import { toucheSecret } from './permissions';
import { confiner } from '../../shared/confinement';
import { lienApercu, noterDossierMontre } from './apercu';

/** Sous-dossier des captures, dans le dossier de la session. */
export const SOUS_DOSSIER_CAPTURES = 'captures';
/** Aucun fichier n’est copié (aperçu et partage réseau) : la limite ne sert qu’à écarter l’absurde. */
export const TAILLE_MAX = 2 * 1024 * 1024 * 1024;

const IMAGES = new Set(['.png', '.jpg', '.jpeg', '.webp', '.gif', '.avif']);
const TEXTES = new Set(['.md', '.txt', '.json', '.html', '.htm', '.css', '.js', '.mjs', '.ts', '.tsx', '.log', '.csv', '.svg', '.yml', '.yaml']);
export type TypePiece = 'image' | 'texte' | 'fichier' | 'dossier';
export const typePiece = (nom: string): TypePiece => {
  const e = path.extname(nom).toLowerCase();
  return IMAGES.has(e) ? 'image' : TEXTES.has(e) ? 'texte' : 'fichier';
};

export async function initPiecesDb(): Promise<void> {
  await sqlRaw(`CREATE TABLE IF NOT EXISTS staff_pieces (
    id serial PRIMARY KEY, session_id integer, message_id integer, nom text NOT NULL, source text NOT NULL, stockage text NOT NULL,
    type text NOT NULL, taille integer NOT NULL, legende text NOT NULL DEFAULT '', cree_le timestamptz NOT NULL DEFAULT now())`);
  await sqlRaw(`ALTER TABLE staff_notifications ADD COLUMN IF NOT EXISTS pieces jsonb NOT NULL DEFAULT '[]'::jsonb`);
}

/** Le fichier peut-il être montré par cette session ? (chemin réel sous son dossier, pas de secret, taille). */
export function controlerSource(dossierSession: string, chemin: string, dossierPermis = false): { reel: string; taille: number; dossier?: boolean } {
  const abs = path.resolve(dossierSession, chemin);
  if (!fs.existsSync(abs)) throw new Error(`err introuvable ${chemin}`);
  let reel: string;
  try { reel = confiner(dossierSession, abs); } catch { throw new Error('err chemin hors de ton dossier de travail'); }
  if (toucheSecret('Read', { file_path: reel }) || toucheSecret('Read', { file_path: abs })) throw new Error('err secret : ce fichier ne peut pas être montré');
  const st = fs.statSync(reel);
  if (dossierPermis && st.isDirectory()) return { reel, taille: 0, dossier: true };
  if (!st.isFile()) throw new Error('err ce n’est pas un fichier');
  if (st.size > TAILLE_MAX) throw new Error('err fichier trop gros (2 Go au plus)');
  return { reel, taille: st.size };
}

/** Chemins réseau d'un fichier du serveur (partages Samba « app » = /opt/staff et « srv » = /srv, joignables par Tailscale). */
export const HOTE_RESEAU = process.env.STAFF_HOTE_RESEAU || 'serveur';
export const IP_RESEAU = process.env.STAFF_IP_RESEAU || '100.64.12.34';
/** `apercu` : lien http par Tailscale (serveur d'aperçu, sous /opt/staff/espace seulement), ouvert en premier. */
export interface CheminsReseau { apercu?: string | null; apercu_ip?: string | null; smb: string; windows: string; smb_ip: string; windows_ip: string }
export function cheminsReseau(reel: string): CheminsReseau | null {
  const partage = reel.startsWith('/opt/staff/') ? { nom: 'app', reste: reel.slice('/opt/staff/'.length) } : reel.startsWith('/srv/') ? { nom: 'srv', reste: reel.slice('/srv/'.length) } : null;
  if (!partage) return null;
  const parts = partage.reste.split('/');
  const smb = (h: string) => `smb://${h}/${partage.nom}/${parts.map(encodeURIComponent).join('/')}`;
  const win = (h: string) => `\\\\${h}\\${partage.nom}\\${parts.join('\\')}`;
  return { apercu: lienApercu(reel, HOTE_RESEAU), apercu_ip: lienApercu(reel, IP_RESEAU), smb: smb(HOTE_RESEAU), windows: win(HOTE_RESEAU), smb_ip: smb(IP_RESEAU), windows_ip: win(IP_RESEAU) };
}

/** Enregistre un fichier montré (aucune copie : l’opérateur l'ouvre par le réseau). */
export async function joindre(sessionId: number, dossierSession: string, chemin: string, legende = '', messageId: number | null = null) {
  const { reel, taille, dossier } = controlerSource(dossierSession, chemin, true);
  const nom = path.basename(reel) + (dossier ? '/' : '');
  // Un dossier montré explicitement reçoit une liste simple dans l'aperçu.
  if (dossier) noterDossierMontre(reel);
  const reseau = cheminsReseau(reel);
  if (dossier && reseau?.apercu) { reseau.apercu += '/'; if (reseau.apercu_ip) reseau.apercu_ip += '/'; }
  const r = await sqlRaw(`INSERT INTO staff_pieces (session_id, message_id, nom, source, stockage, type, taille, legende) VALUES ($1,$2,$3,$4,'',$5,$6,$7) RETURNING id, nom, type, taille, legende, source`,
    [sessionId, messageId, nom.slice(0, 200), reel, dossier ? 'dossier' : typePiece(nom), taille, legende.slice(0, 300)]);
  return { ...r.rows[0], reseau } as { id: number; nom: string; type: TypePiece; taille: number; legende: string; source: string; reseau: CheminsReseau | null };
}

/** Plages internes (audit SSRF du 29/11) : boucle, privées, lien local, CGNAT/Tailscale, « ce réseau », IPv6 locales. */
const INTERNES = new net.BlockList();
for (const [r, n] of [['127.0.0.0', 8], ['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['169.254.0.0', 16], ['100.64.0.0', 10], ['0.0.0.0', 8], ['198.18.0.0', 15]] as const) INTERNES.addSubnet(r, n, 'ipv4');
INTERNES.addAddress('::', 'ipv6'); INTERNES.addAddress('::1', 'ipv6');
INTERNES.addSubnet('fc00::', 7, 'ipv6'); INTERNES.addSubnet('fe80::', 10, 'ipv6');

/**
 * Adresse IP interne ? Normalisée par ipaddr.js (IPv4 mappée, formes hexa → IPv4) ; seule la plage « unicast » publique passe,
 * et la liste de blocage couvre en plus ce qu'ipaddr.js classe unicast (198.18/15…). Une adresse illisible est considérée interne.
 */
export function ipInterne(ip: string): boolean {
  const x = ip.trim().replace(/^\[|\]$/g, '');
  if (!ipaddr.isValid(x)) return true;
  const a = ipaddr.process(x);
  if (a.range() !== 'unicast') return true; // boucle, privée, multicast, 64:ff9b::/96, CGNAT, lien local, réservée…
  const texte = a.toString();
  return INTERNES.check(texte, a.kind() === 'ipv4' ? 'ipv4' : 'ipv6');
}

/** Seul hôte capturable (les agents ne capturent que leur jeu) ; sinon des fichiers HTML de leur dossier. */
export const HOTE_CAPTURE = process.env.STAFF_HOTE_CAPTURE || 'app.example.org';

/**
 * Cible de capture (surface réduite, revue de sécurité du 29/11) : (a) un fichier .html du dossier de la session,
 * en file:// après realpath ; (b) https://app.example.org/… — aucune autre URL.
 */
export async function cibleCapture(cible: string, dossierSession: string): Promise<string> {
  if (/^[a-z][a-z0-9+.-]*:/i.test(cible) && !/^file:/i.test(cible)) {
    let u: URL;
    try { u = new URL(cible); } catch { throw new Error('err capture : URL invalide'); }
    if (u.protocol !== 'https:' || u.hostname !== HOTE_CAPTURE || u.port || u.username || u.password) {
      throw new Error(`err capture : seules https://${HOTE_CAPTURE}/… et les pages HTML de ton dossier sont capturables`);
    }
    return u.toString();
  }
  const chemin = /^file:/i.test(cible) ? fileURLToPath(cible) : cible;
  const { reel } = controlerSource(dossierSession, chemin);
  if (!/\.html?$/i.test(reel)) throw new Error('err capture : fichier .html attendu');
  return pathToFileURL(reel).toString();
}

/**
 * Capture Playwright, surface minimale : aucun hôte résolu sauf Démo (--host-resolver-rules), toutes les requêtes du
 * CONTEXTE filtrées (hôte Démo en https, ou fichier sous le dossier réel de la session), service workers bloqués,
 * WebSocket fermés, JavaScript seulement pour ces sources (la page elle-même en fait partie).
 */
export async function capturer(url: string, mobile: boolean, dossierSession: string): Promise<string> {
  const require = createRequire('/opt/staff/mip/');
  const { chromium } = require('playwright-core');
  const dossier = path.join(dossierSession, SOUS_DOSSIER_CAPTURES);
  fs.mkdirSync(dossier, { recursive: true });
  const horo = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '');
  const sortie = path.join(dossier, `capture-${horo}-${mobile ? 'mobile' : 'pc'}.png`);
  let racineReelle: string;
  try { racineReelle = fs.realpathSync(dossierSession); } catch { racineReelle = path.resolve(dossierSession); }
  const permise = (u: string): boolean => {
    if (u.startsWith('data:') || u.startsWith('blob:')) return true;
    if (u.startsWith('file:')) {
      try {
        const reel = confiner(dossierSession, fileURLToPath(u)); // chemins réels, liens intermédiaires refusés
        return fs.existsSync(reel) && !toucheSecret('Read', { file_path: reel });
      } catch { return false; }
    }
    try { const x = new URL(u); return x.protocol === 'https:' && x.hostname === HOTE_CAPTURE && !x.port; } catch { return false; }
  };
  let refusee = '';
  const nav = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', `--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE ${HOTE_CAPTURE}`] });
  try {
    const ctx = await nav.newContext({ viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 }, deviceScaleFactor: 2, isMobile: mobile, hasTouch: mobile, serviceWorkers: 'block' });
    await ctx.route('**/*', (route: any) => (permise(route.request().url()) ? route.continue() : (refusee ||= route.request().url(), route.abort())));
    await ctx.routeWebSocket(/.*/, (ws: any) => ws.close());
    const p = await ctx.newPage();
    p.on('request', (r: any) => { if (!permise(r.url())) refusee ||= r.url(); }); // redirections comprises
    await p.goto(url, { waitUntil: 'networkidle', timeout: 30_000 });
    await p.waitForTimeout(800);
    await p.screenshot({ path: sortie, fullPage: false });
  } catch (e) { fs.rmSync(sortie, { force: true }); throw e; }
  finally { await nav.close(); }
  return sortie;
}

/** Pour les tests : requêtes refusées pendant la dernière capture (diagnostic). */
export const CAPTURE_HOTES_PERMIS = () => [HOTE_CAPTURE];
