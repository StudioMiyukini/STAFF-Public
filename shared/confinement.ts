/*
 * @id     staff.shared.confinement
 * @do     confiner_chemins
 * @role   securite
 * @layer  partage
 * @human  Staff : confinement d'un chemin dans un dossier par chemins RÉELS (realpath de l'ancêtre existant le plus profond + segments restants), avec refus de tout lien symbolique intermédiaire — remplace les contrôles lexicaux (path.resolve + startsWith).
 */
import fs from 'node:fs';
import path from 'node:path';

/** Chemin réel d'un chemin peut-être inexistant : realpath de l'ancêtre existant le plus profond, puis les segments restants. */
export function cheminReel(p: string, profondeur = 0): string {
  let courant = path.resolve(p);
  const reste: string[] = [];
  for (;;) {
    try { return path.join(fs.realpathSync(courant), ...reste); } catch { /* n'existe pas encore, ou lien pendant */ }
    // Lien symbolique PENDANT (cible inexistante) : on suit sa cible, sinon une écriture le suivrait hors du dossier.
    try {
      if (fs.lstatSync(courant).isSymbolicLink()) {
        if (profondeur > 40) throw new Error('trop de liens symboliques');
        return cheminReel(path.join(path.resolve(path.dirname(courant), fs.readlinkSync(courant)), ...reste), profondeur + 1);
      }
    } catch (e) { if ((e as Error).message === 'trop de liens symboliques') throw e; }
    const parent = path.dirname(courant);
    if (parent === courant) return path.join(courant, ...reste);
    reste.unshift(path.basename(courant));
    courant = parent;
  }
}

const dedans = (x: string, racine: string) => x === racine || x.startsWith(racine + path.sep);

/**
 * Confine `cible` (absolue, ou relative à `racine`) dans `racine`. Renvoie le chemin réel ; lève une erreur si :
 * - le chemin réel sort de la racine (lien symbolique ou `..`) ;
 * - un composant INTERMÉDIAIRE (dossier entre la racine et la cible) est un lien symbolique, même vers l'intérieur.
 * La cible elle-même peut être un lien si sa destination réelle reste dans la racine.
 */
export function confiner(racine: string, cible: string): string {
  const racineReelle = cheminReel(racine);
  const abs = path.resolve(racine, cible);
  const reel = cheminReel(abs);
  if (!dedans(reel, racineReelle)) throw new Error('chemin hors du dossier autorisé');
  // Composants intermédiaires, comptés depuis la racine (forme lexicale ou réelle du chemin demandé).
  const base = [path.resolve(racine), racineReelle].find((r) => abs === r || abs.startsWith(r + path.sep));
  if (base) {
    const segs = path.relative(base, abs).split(path.sep).filter(Boolean);
    let p = base;
    for (const seg of segs.slice(0, -1)) {
      p = path.join(p, seg);
      let st: fs.Stats;
      try { st = fs.lstatSync(p); } catch { break; } // la suite n'existe pas encore : rien à suivre
      if (st.isSymbolicLink()) throw new Error(`lien symbolique intermédiaire refusé : ${p}`);
    }
  }
  return reel;
}

/** Variante booléenne. */
export function estConfine(racine: string, cible: string): boolean {
  try { confiner(racine, cible); return true; } catch { return false; }
}

/** Dossiers jamais inscriptibles en plus (ni eux, ni leurs ancêtres, ni leur contenu) : secrets, code de Staff, clés SSH, ~/.local/bin (binaires lancés par le relais). */
export function zonesProtegees(home: string): string[] {
  return ['/opt/staff/.secrets', '/opt/staff/.secrets-2', '/opt/staff/app', path.join(home, '.ssh'), path.join(home, '.local/bin')];
}

/**
 * `ecriture_en_plus` (bac à sable Codex) vérifié par chemin RÉEL : refus de `/`, du HOME lui-même, de tout ancêtre ou
 * descendant d'une zone protégée (.secrets, apps/staff, ~/.ssh). Renvoie la raison du refus, ou null.
 * `reel` : résolution des liens (injectable pour les tests).
 */
export function refusEcritureEnPlus(d: string, home: string, reel: (p: string) => string = cheminReel): string | null {
  if (typeof d !== 'string' || !/^(~\/|\/)/.test(d)) return `ecriture_en_plus : chemin absolu ou ~/… attendu (${String(d).slice(0, 80)})`;
  const brut = d.startsWith('~/') ? path.join(home, d.slice(2)) : d;
  let r: string;
  try { r = reel(path.resolve(brut)); } catch { return `ecriture_en_plus : chemin illisible (${d})`; }
  const dans = (a: string, b: string) => a === b || a.startsWith(b.endsWith('/') ? b : b + '/');
  if (r === '/' ) return 'ecriture_en_plus : la racine / est refusée';
  if (r === path.resolve(home)) return 'ecriture_en_plus : le HOME lui-même est refusé';
  for (const z of zonesProtegees(home)) {
    let zr = z;
    try { zr = reel(z); } catch { /* zone absente : chemin lexical */ }
    for (const zone of new Set([z, zr])) if (dans(zone, r) || dans(r, zone)) return `ecriture_en_plus : ${d} touche une zone protégée (${zone})`;
  }
  return null;
}
