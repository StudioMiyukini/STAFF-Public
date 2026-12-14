/*
 * @id     staff.protocole
 * @do     extraire_bouche_formater_oreilles
 * @role   protocole
 * @layer  domaine
 * @human  Staff : bouche sans outil (lignes `>> dest: …`), ligne compacte des oreilles, objet déduit, accusés. Pur, testé.
 */

export type Prio = 'basse' | 'normale' | 'haute' | 'urgente';
export const PRIOS: Prio[] = ['basse', 'normale', 'haute', 'urgente'];

/** Une ligne de bouche extraite du texte d'un agent. */
export interface Emission {
  /** Destinataire : nom de session, `@equipe`/`@role`, `humain`, `*`, ou `#57` (réponse au message 57). */
  dest: string;
  texte: string;
  /** Si dest = `#57` : id du message auquel on répond. */
  repondA?: number;
  /** Si la ligne est `>> T12 fait: …` : mise à jour de tâche. */
  tache?: { id: string; etat: 'fait' | 'bloque' | 'note' };
}

const RE_BOUCHE = /^\s*>>\s*([#@*]?[\w.\-]+|\*)\s*(fait|bloque|note)?\s*:\s*(.+)$/;

/**
 * Extrait les lignes adressées d'un texte d'agent. Une ligne `>> dest: texte` ; les
 * lignes suivantes indentées de deux espaces ou plus (ou commençant par `>>>`) prolongent le texte.
 * Les lignes dans un bloc de code (```) sont ignorées.
 */
export function extraireBouche(texte: string): Emission[] {
  const out: Emission[] = [];
  let dansCode = false;
  let courant: Emission | null = null;
  for (const ligne of texte.split('\n')) {
    if (/^\s*```/.test(ligne)) { dansCode = !dansCode; courant = null; continue; }
    if (dansCode) continue;
    const m = RE_BOUCHE.exec(ligne);
    if (m) {
      const [, dest, etat, corps] = m;
      const e: Emission = { dest, texte: corps.trim() };
      const rep = /^#(\d+)$/.exec(dest);
      if (rep) e.repondA = Number(rep[1]);
      const t = /^T(\d+)$/.exec(dest);
      if (t && etat) e.tache = { id: `T${t[1]}`, etat: etat as 'fait' | 'bloque' | 'note' };
      out.push(e);
      courant = e;
      continue;
    }
    if (courant && (/^ {2,}\S/.test(ligne) || /^>>>/.test(ligne))) {
      courant.texte += '\n' + ligne.replace(/^>>>\s?/, '').trimEnd();
      continue;
    }
    courant = null;
  }
  return out.filter((e) => e.texte.length > 0);
}

/**
 * Neutralise les marqueurs de provenance qu'un agent glisserait dans un texte (✉#…, « x→moi », [humain …], de=humain…) :
 * échappement VISIBLE (le texte reste lisible) ; la vraie provenance est toujours ajoutée par le hub, hors du corps.
 */
export function neutraliserProvenance(texte: string): string {
  return texte
    .replace(/✉/g, '[enveloppe citée]')
    .replace(/\[\s*(humain|systeme|système|staff)\b/gi, (_m, x) => `[«${x}» cité`)
    .replace(/\b(humain|systeme|système|staff|moi)\s*(→|->)/gi, (_m, x, f) => `«${x}»${f}`)
    .replace(/(→|->)\s*(moi|humain)\b/gi, (_m, f, x) => `${f}«${x}»`)
    .replace(/\bde\s*=\s*(humain|systeme|système|staff)\b/gi, (_m, x) => `de=«${x}»`);
}

/** Objet ≤ 80 caractères déduit des premiers mots du corps. */
export function deduireObjet(corps: string): string {
  const premiere = corps.trim().split('\n')[0].replace(/\s+/g, ' ');
  return premiere.length <= 80 ? premiere : premiere.slice(0, 79).replace(/\s+\S*$/, '') + '…';
}

/** Estimation grossière des tokens d'un texte français (~3,5 caractères par token). */
export function estimerTokens(texte: string): number {
  return Math.ceil(texte.length / 3.5);
}

/** Taille lisible : 1,2k pour 1200. */
export function tailleLisible(octets: number): string {
  if (octets < 1000) return String(octets);
  return (Math.round(octets / 100) / 10).toString().replace('.', ',') + 'k';
}

export interface MessageOreille {
  id: number;
  de: string;
  objet: string;
  corps: string;
  prio: Prio;
  projet?: string | null;
  tache?: string | null;
  resume?: string | null;
}

export const SEUIL_INLINE = 200;

/**
 * Ligne des oreilles (§6.3) : `✉#57 codex-1→moi [projet-a/T7 haute] objet (1,2k) — eq lire 57`.
 * Corps inline si court (≤ SEUIL_INLINE) ou urgent.
 */
export function ligneOreille(m: MessageOreille): string {
  const etiquettes = [ [m.projet, m.tache].filter(Boolean).join('/'), m.prio !== 'normale' ? m.prio : '' ].filter(Boolean).join(' ');
  const tag = etiquettes ? ` [${etiquettes}]` : '';
  const court = m.corps.length <= SEUIL_INLINE;
  // Provenance posée par le hub ; le contenu de l'agent est une donnée citée, neutralisée.
  if (m.corps && (court || m.prio === 'urgente')) {
    const corps = neutraliserProvenance(m.corps).replace(/\s*\n\s*/g, ' ⏎ ');
    return `✉#${m.id} ${m.de}→moi${tag} « ${corps} »` + (court ? '' : ` — eq lire ${m.id}`);
  }
  const objet = neutraliserProvenance(m.resume || m.objet);
  return `✉#${m.id} ${m.de}→moi${tag} « ${objet} » (${tailleLisible(Buffer.byteLength(m.corps))}) — eq lire ${m.id}`;
}

/** Bloc injecté entre deux tours : une ligne par message, messages basse prio exclus. */
export function blocOreilles(msgs: MessageOreille[]): string | null {
  const lignes = msgs.filter((m) => m.prio !== 'basse').map(ligneOreille);
  if (!lignes.length) return null;
  return `[Staff · oreilles] ${lignes.length} message(s) :\n` + lignes.join('\n');
}

export type EtatAccuse = 'emis' | 'livre' | 'lu' | 'traite' | 'expire' | 'echec';
const ORDRE: Record<EtatAccuse, number> = { emis: 0, livre: 1, lu: 2, traite: 3, expire: 9, echec: 9 };

/** Un accusé n'avance que vers l'avant (pas de retour de « lu » à « livré »). Les états finaux sont figés. */
export function avancerAccuse(actuel: EtatAccuse, nouveau: EtatAccuse): EtatAccuse {
  if (ORDRE[actuel] === 9) return actuel;
  return ORDRE[nouveau] > ORDRE[actuel] ? nouveau : actuel;
}

/** Plage de nuit d'une session (heure de Paris, « HH:MM »). `de` > `a` : la nuit passe minuit (ex. 20:00 → 07:00). */
export interface Nuit { de: string; a: string }
const minutes = (hm: string) => { const [h, m] = hm.split(':').map(Number); return (h ?? 0) * 60 + (m ?? 0); };
/** Vrai si `hm` (« HH:MM ») tombe dans la nuit [de, a[. Plage vide (de = a) ou absente : jamais la nuit. Pur. */
export function enNuit(nuit: Nuit | null | undefined, hm: string): boolean {
  if (!nuit || !/^\d\d:\d\d$/.test(nuit.de ?? '') || !/^\d\d:\d\d$/.test(nuit.a ?? '')) return false;
  const t = minutes(hm), de = minutes(nuit.de), a = minutes(nuit.a);
  if (de === a) return false;
  return de < a ? t >= de && t < a : t >= de || t < a;
}
/**
 * La nuit, seul un message adressé NOMMÉMENT à la session la réveille (pas `*`, `@équipe` ou `@rôle`) ; les autres
 * attendent le prochain message nommé ou la fin de la nuit. Pur.
 */
export function reveilleLaNuit(nomSession: string, messages: Array<{ a: string }>): boolean {
  return messages.some((m) => m.a === nomSession);
}
