/*
 * @id     staff.apercu
 * @do     servir_apercu_fichiers
 * @role   hebergement
 * @layer  service
 * @human  Staff : aperçu par Tailscale des fichiers montrés par les agents (http://serveur:3532/…) — lecture seule sous /opt/staff/espace, realpath, refus des fichiers cachés, des liens qui sortent et des secrets ; types MIME pour que le navigateur ouvre tout (HTML jouable, Markdown rendu, texte lisible, images, PDF, audio, vidéo avec Range).
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { toucheSecret } from './permissions';

export const RACINE_APERCU = '/opt/staff/espace';
export const PORT_APERCU = 3532;
export const HOTE_APERCU = process.env.STAFF_HOTE_RESEAU || 'serveur';
export const IP_APERCU = process.env.STAFF_IP_RESEAU || '100.64.12.34';
/** Dossiers montrés explicitement (eq montrer <dossier>) : seuls ceux-là ont une liste de contenu. Écrit par le hub. */
export const FICHIER_DOSSIERS_MONTRES = process.env.STAFF_APERCU_DOSSIERS || path.join(process.env.HOME || '', '.local/share/staff/apercu-dossiers.json');

/** Lien d'aperçu d'un chemin réel sous la racine (null sinon). */
export function lienApercu(reel: string, hote = HOTE_APERCU): string | null {
  if (!reel.startsWith(RACINE_APERCU + '/')) return null;
  return `http://${hote}:${PORT_APERCU}/${reel.slice(RACINE_APERCU.length + 1).split('/').map(encodeURIComponent).join('/')}`;
}

// ───────────────────────── Types ─────────────────────────
export type Rendu = 'html' | 'markdown' | 'texte' | 'natif' | 'telechargement';
const NATIFS: Record<string, string> = {
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.avif': 'image/avif',
  '.ico': 'image/x-icon', '.bmp': 'image/bmp', '.pdf': 'application/pdf',
  '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.oga': 'audio/ogg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.flac': 'audio/flac', '.opus': 'audio/ogg',
  '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.ogv': 'video/ogg',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.otf': 'font/otf',
  '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json',
};
/** Ressources de page (servies avec leur vrai type pour qu'un jeu fonctionne ; lisibles en texte si on les ouvre seules). */
const RESSOURCES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.map': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
};
const TEXTES = new Set(['.txt', '.log', '.csv', '.tsv', '.yml', '.yaml', '.toml', '.ini', '.xml', '.ts', '.tsx', '.jsx', '.py', '.sh', '.rs', '.go', '.java', '.c', '.h', '.cpp', '.sql', '.diff', '.patch', '.srt', '.vtt', '.conf', '']);

export function typeDe(fichier: string): { rendu: Rendu; mime: string } {
  const e = path.extname(fichier).toLowerCase();
  if (e === '.html' || e === '.htm') return { rendu: 'html', mime: 'text/html; charset=utf-8' };
  if (e === '.md' || e === '.markdown') return { rendu: 'markdown', mime: 'text/html; charset=utf-8' };
  if (NATIFS[e]) return { rendu: 'natif', mime: NATIFS[e]! };
  if (RESSOURCES[e]) return { rendu: 'natif', mime: RESSOURCES[e]! };
  if (TEXTES.has(e)) return { rendu: 'texte', mime: 'text/plain; charset=utf-8' };
  return { rendu: 'telechargement', mime: 'application/octet-stream' };
}
/** Ouverts seuls dans un onglet, ces fichiers sont présentés en texte lisible (ils restent bruts quand une page les charge). */
const LISIBLES_EN_PAGE = new Set(['.css', '.js', '.mjs', '.json', '.map']);

// ───────────────────────── Résolution sûre ─────────────────────────
export type Resolution = { ok: true; reel: string; dossier: boolean } | { ok: false; code: 400 | 403 | 404; raison: string };

/**
 * Chemin d'URL → fichier réel. Refus : segment caché (commençant par « . »), octet nul, traversée, lien symbolique dont la cible
 * sort de la racine, secret (règle du socle sur le chemin demandé ET sur le chemin réel). Pur, à la lecture du disque près.
 */
export function resoudre(racine: string, urlPath: string): Resolution {
  let p: string;
  try { p = decodeURIComponent(urlPath.split('?')[0]!.split('#')[0]!); } catch { return { ok: false, code: 400, raison: 'chemin illisible' }; }
  if (p.includes('\0') || p.includes('\\')) return { ok: false, code: 400, raison: 'chemin invalide' };
  const segs = p.split('/').filter(Boolean);
  if (segs.some((x) => x === '..' || x.startsWith('.'))) return { ok: false, code: 403, raison: 'fichier caché ou chemin interdit' };
  let racineReelle: string;
  try { racineReelle = fs.realpathSync(racine); } catch { return { ok: false, code: 404, raison: 'racine absente' }; }
  const demande = path.join(racineReelle, ...segs);
  if (toucheSecret('Read', { file_path: demande })) return { ok: false, code: 403, raison: 'secret' };
  let reel: string;
  try { reel = fs.realpathSync(demande); } catch { return { ok: false, code: 404, raison: 'introuvable' }; }
  if (reel !== racineReelle && !reel.startsWith(racineReelle + path.sep)) return { ok: false, code: 403, raison: 'lien hors de la racine' };
  if (path.relative(racineReelle, reel).split(path.sep).some((x) => x.startsWith('.'))) return { ok: false, code: 403, raison: 'fichier caché' };
  if (toucheSecret('Read', { file_path: reel })) return { ok: false, code: 403, raison: 'secret' };
  let st: fs.Stats;
  try { st = fs.statSync(reel); } catch { return { ok: false, code: 404, raison: 'introuvable' }; }
  if (st.isDirectory()) return { ok: true, reel, dossier: true };
  if (!st.isFile()) return { ok: false, code: 403, raison: 'pas un fichier' };
  return { ok: true, reel, dossier: false };
}

// ───────────────────────── Rendus HTML (tout échappé) ─────────────────────────
export const echapper = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
/** Lien Markdown sûr : http(s), ancre ou chemin relatif ; tout le reste (javascript:, data:…) est neutralisé. */
const urlSure = (u: string) => (/^(https?:\/\/|#|\.{0,2}\/|[\w%-][\w%./-]*$)/i.test(u.trim()) && !/^\s*(javascript|data|vbscript):/i.test(u) ? u.trim() : '#');

function enLigne(t: string): string {
  // Le texte est d'abord échappé ; les marques Markdown n'utilisent que des caractères non échappés.
  const codes: string[] = [];
  let s = echapper(t).replace(/`([^`]+)`/g, (_m, c) => `\u0000${codes.push(`<code>${c}</code>`) - 1}\u0000`);
  s = s.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_m, alt, u) => `<img alt="${alt}" src="${echapper(urlSure(u.replace(/&amp;/g, '&')))}">`)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, txt, u) => `<a href="${echapper(urlSure(u.replace(/&amp;/g, '&')))}" rel="noreferrer">${txt}</a>`)
    .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|[^*])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>')
    .replace(/~~([^~]+)~~/g, '<del>$1</del>');
  return s.replace(/\u0000(\d+)\u0000/g, (_m, i) => codes[Number(i)]!);
}

/** Markdown → HTML lisible : titres, listes, citations, blocs de code, tableaux simples, liens et images sûrs. Aucun HTML brut. */
export function markdownVersHtml(md: string): string {
  const l = md.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let i = 0;
  const liste: string[] = [];
  const fermer = () => { while (liste.length) out.push(`</${liste.pop()}>`); };
  while (i < l.length) {
    const x = l[i]!;
    const fence = /^\s*(```|~~~)/.exec(x);
    if (fence) {
      fermer();
      const bloc: string[] = []; i++;
      while (i < l.length && !l[i]!.trim().startsWith(fence[1]!)) bloc.push(l[i++]!);
      i++; out.push(`<pre><code>${echapper(bloc.join('\n'))}</code></pre>`); continue;
    }
    if (/^\s*$/.test(x)) { fermer(); i++; continue; }
    const h = /^(#{1,6})\s+(.*)$/.exec(x);
    if (h) { fermer(); out.push(`<h${h[1]!.length}>${enLigne(h[2]!)}</h${h[1]!.length}>`); i++; continue; }
    if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(x)) { fermer(); out.push('<hr>'); i++; continue; }
    if (/^\s*>/.test(x)) {
      fermer(); const b: string[] = [];
      while (i < l.length && /^\s*>/.test(l[i]!)) b.push(l[i++]!.replace(/^\s*>\s?/, ''));
      out.push(`<blockquote>${markdownVersHtml(b.join('\n'))}</blockquote>`); continue;
    }
    if (/^\s*\|.*\|\s*$/.test(x) && i + 1 < l.length && /^\s*\|[\s:|-]+\|\s*$/.test(l[i + 1]!)) {
      fermer();
      const cellules = (r: string) => r.trim().replace(/^\||\|$/g, '').split('|').map((c) => enLigne(c.trim()));
      const tete = cellules(x); i += 2; const lignes: string[][] = [];
      while (i < l.length && /^\s*\|.*\|\s*$/.test(l[i]!)) lignes.push(cellules(l[i++]!));
      out.push(`<div class="t"><table><thead><tr>${tete.map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${lignes.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`);
      continue;
    }
    const li = /^\s*([-*+]|\d+[.)])\s+(.*)$/.exec(x);
    if (li) {
      const genre = /\d/.test(li[1]!) ? 'ol' : 'ul';
      if (liste[liste.length - 1] !== genre) { fermer(); out.push(`<${genre}>`); liste.push(genre); }
      const coche = /^\[([ xX])\]\s+(.*)$/.exec(li[2]!);
      out.push(`<li>${coche ? `${coche[1] === ' ' ? '☐' : '☑'} ${enLigne(coche[2]!)}` : enLigne(li[2]!)}</li>`); i++; continue;
    }
    fermer();
    const para: string[] = [];
    while (i < l.length && l[i]!.trim() && !/^(#{1,6}\s|\s*```|\s*~~~|\s*>|\s*([-*+]|\d+[.)])\s+)/.test(l[i]!)) para.push(l[i++]!);
    if (!para.length) { para.push(l[i++]!); }
    out.push(`<p>${para.map(enLigne).join('<br>')}</p>`);
  }
  fermer();
  return out.join('\n');
}

const STYLE = `:root{color-scheme:light dark}body{margin:0;font:16px/1.55 system-ui,-apple-system,sans-serif;background:Canvas;color:CanvasText}
main{max-width:860px;margin:0 auto;padding:16px 16px 48px;overflow-wrap:anywhere}header{display:flex;flex-wrap:wrap;gap:6px 16px;align-items:baseline;
padding:10px 16px;border-bottom:1px solid #8884;font-size:.85rem}header strong{font-size:1rem}a{color:LinkText}pre{white-space:pre-wrap;
word-break:break-word;background:#8881;padding:12px;border-radius:8px;font:13.5px/1.5 ui-monospace,Menlo,Consolas,monospace}
code{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:.92em}img{max-width:100%}blockquote{margin:0;padding-left:12px;border-left:3px solid #8886}
h1{font-size:1.55rem;line-height:1.25}h2{font-size:1.25rem}h3{font-size:1.08rem}.t{overflow-x:auto}table{border-collapse:collapse}td,th{border:1px solid #8886;padding:4px 8px;text-align:left}ul.d{list-style:none;padding:0}ul.d li{padding:6px 0;border-bottom:1px solid #8883}`;
/** CSP des pages générées par l'aperçu (Markdown, texte, listes) : rien d'exécutable, images locales seulement. */
export const CSP_GENEREE = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; media-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'";
/** CSP du HTML d'agent : la page fonctionne avec ses ressources, mais n'appelle rien à l'extérieur. */
export const CSP_AGENT = "default-src 'self' data: blob: 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'";

export function page(titre: string, entete: string, corps: string): string {
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${echapper(titre)}</title><style>${STYLE}</style></head><body><header>${entete}</header><main>${corps}</main></body></html>`;
}

/** Liste simple d'un dossier montré : fichiers non cachés et non secrets. */
export function listeDossier(reel: string, urlDossier: string): string {
  const base = urlDossier.endsWith('/') ? urlDossier : urlDossier + '/';
  const entrees = fs.readdirSync(reel, { withFileTypes: true })
    .filter((e) => !e.name.startsWith('.') && !toucheSecret('Read', { file_path: path.join(reel, e.name) }))
    .sort((a, b) => Number(b.isDirectory()) - Number(a.isDirectory()) || a.name.localeCompare(b.name));
  return `<ul class="d">${entrees.map((e) => `<li>${e.isDirectory() ? '📁' : '📄'} <a href="${echapper(base + encodeURIComponent(e.name))}${e.isDirectory() ? '/' : ''}">${echapper(e.name)}</a></li>`).join('')}</ul>`;
}

function dossiersMontres(): Set<string> {
  try { return new Set(JSON.parse(fs.readFileSync(FICHIER_DOSSIERS_MONTRES, 'utf8'))); } catch { return new Set(); }
}
/** Ajoute un dossier à la liste des dossiers montrés (appelé par le hub sur `eq montrer <dossier>`). */
export function noterDossierMontre(reel: string): void {
  const s = dossiersMontres(); s.add(reel);
  fs.mkdirSync(path.dirname(FICHIER_DOSSIERS_MONTRES), { recursive: true });
  fs.writeFileSync(FICHIER_DOSSIERS_MONTRES, JSON.stringify([...s].slice(-500)), { mode: 0o600 });
}

// ───────────────────────── Serveur ─────────────────────────
const COMMUNS = { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cross-Origin-Resource-Policy': 'same-origin', 'X-Frame-Options': 'DENY' };

export function creerServeurApercu(racine = RACINE_APERCU): http.Server {
  return http.createServer((req, res) => {
    const envoyer = (code: number, type: string, corps: string, extra: Record<string, string> = {}) => {
      res.writeHead(code, { ...COMMUNS, 'Content-Type': type, 'Content-Security-Policy': CSP_GENEREE, 'Cache-Control': 'no-store', 'Content-Length': String(Buffer.byteLength(corps)), ...extra });
      res.end(req.method === 'HEAD' ? undefined : corps);
    };
    if (req.method !== 'GET' && req.method !== 'HEAD') { envoyer(405, 'text/plain; charset=utf-8', 'lecture seule', { Allow: 'GET, HEAD' }); return; }
    const url = new URL(req.url || '/', 'http://apercu');
    const r = resoudre(racine, url.pathname);
    if (!r.ok) { envoyer(r.code, 'text/plain; charset=utf-8', r.code === 404 ? 'introuvable' : `refusé : ${r.raison}`); return; }
    const nom = path.basename(r.reel);
    const relatif = path.relative(fs.realpathSync(racine), r.reel);
    const entete = (extra = '') => `<strong>${echapper(nom)}</strong><span>${echapper(relatif || '/')}</span>${extra}`;

    if (r.dossier) {
      if (!url.pathname.endsWith('/')) { res.writeHead(301, { ...COMMUNS, Location: url.pathname + '/' }); res.end(); return; }
      if (dossiersMontres().has(r.reel)) { envoyer(200, 'text/html; charset=utf-8', page(nom, entete(), listeDossier(r.reel, url.pathname))); return; }
      const index = path.join(r.reel, 'index.html');
      if (fs.existsSync(index)) { res.writeHead(302, { ...COMMUNS, Location: url.pathname + 'index.html' }); res.end(); return; }
      envoyer(404, 'text/plain; charset=utf-8', 'pas de liste pour ce dossier (il n’a pas été montré)'); return;
    }

    const t = typeDe(nom);
    const ext = path.extname(nom).toLowerCase();
    const brut = url.searchParams.has('brut');
    const lireTexte = () => fs.readFileSync(r.reel, 'utf8');
    const lienSource = `<a href="?brut">source</a>`;

    if (t.rendu === 'markdown' && !brut) { envoyer(200, t.mime, page(nom, entete(lienSource), markdownVersHtml(lireTexte()))); return; }
    // Ouvert directement dans un onglet (pas chargé par une page) : texte lisible sur mobile, avec un lien « brut ».
    if ((t.rendu === 'texte' || LISIBLES_EN_PAGE.has(ext)) && !brut && req.headers['sec-fetch-dest'] === 'document') {
      envoyer(200, 'text/html; charset=utf-8', page(nom, entete(`<a href="?brut">brut</a>`), `<pre>${echapper(lireTexte())}</pre>`)); return;
    }
    const mime = t.rendu === 'markdown' || (t.rendu === 'html' && brut) ? 'text/plain; charset=utf-8' : t.mime;
    const st = fs.statSync(r.reel);
    const entetes: Record<string, string> = {
      ...COMMUNS, 'Content-Type': mime, 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes',
      'Content-Security-Policy': t.rendu === 'html' || ext === '.svg' ? CSP_AGENT : CSP_GENEREE,
    };
    if (t.rendu === 'telechargement') entetes['Content-Disposition'] = `attachment; filename*=UTF-8''${encodeURIComponent(nom)}`;
    // Plages d'octets (vidéo et audio sur iPhone, reprise de téléchargement).
    const plage = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range || ''));
    if (plage && (plage[1] || plage[2])) {
      let debut = plage[1] ? Number(plage[1]) : Math.max(0, st.size - Number(plage[2]));
      let fin = plage[1] && plage[2] ? Math.min(Number(plage[2]), st.size - 1) : st.size - 1;
      if (debut >= st.size || debut > fin) { res.writeHead(416, { ...COMMUNS, 'Content-Range': `bytes */${st.size}` }); res.end(); return; }
      res.writeHead(206, { ...entetes, 'Content-Range': `bytes ${debut}-${fin}/${st.size}`, 'Content-Length': String(fin - debut + 1) });
      if (req.method === 'HEAD') { res.end(); return; }
      fs.createReadStream(r.reel, { start: debut, end: fin }).on('error', () => res.destroy()).pipe(res);
      return;
    }
    res.writeHead(200, { ...entetes, 'Content-Length': String(st.size) });
    if (req.method === 'HEAD') { res.end(); return; }
    fs.createReadStream(r.reel).on('error', () => res.destroy()).pipe(res);
  });
}
