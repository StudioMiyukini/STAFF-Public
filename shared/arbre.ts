/*
 * @id     staff.shared.arbre
 * @do     construire_arborescence_des_sessions
 * @role   donnee
 * @layer  partage
 * @human  Staff : arbre des sessions d'une équipe selon leur rôle — chef (superviseur, sinon chef-projet) en tête, rôles groupés dessous (production, qualité, communication, autres), rattachement forcé par `parent` ou `rang`, anciennes sessions renouvelées rattachées à leur suivante. Pur, testé, commun au client.
 */

export type Groupe = 'production' | 'qualite' | 'communication' | 'autres';
export const GROUPES: readonly Groupe[] = ['production', 'qualite', 'communication', 'autres'];
export const RANGS = ['chef', ...GROUPES] as const;
export type Rang = (typeof RANGS)[number];
export const LIBELLE_GROUPE: Record<Groupe, string> = { production: 'Production', qualite: 'Qualité', communication: 'Communication', autres: 'Autres' };

/** Groupe par défaut d'un rôle (profil). Un rôle absent va dans « autres ». */
export const GROUPE_DE_ROLE: Record<string, Groupe> = {
  'lead-dev': 'production', developpeur: 'production', designer: 'production', 'infra-devops': 'production',
  testeur: 'qualite', auditeur: 'qualite', relecteur: 'qualite',
  'community-manager': 'communication', redacteur: 'communication',
};

export interface MembreArbre { id: number; nom: string; profil_id: string | null; equipe: string | null; parent?: string | null; rang?: string | null }
export interface AncienneArbre { id: number; nom: string }

export type Noeud =
  | { type: 'session'; cle: string; id: number; nom: string; enfants: Noeud[]; anciennes: number[] }
  | { type: 'groupe'; cle: string; groupe: Groupe; libelle: string; enfants: Noeud[] };

export interface ArbreEquipe { equipe: string | null; cle: string; chef: number | null; noeuds: Noeud[] }

const AVANT = /^(.+)-avant-\d{12}$/;
/** Nom de la session dont `nom` est l'ancienne version renouvelée (`<nom>-avant-AAAAMMJJhhmm`), sinon null. */
export function baseRenouvelee(nom: string): string | null {
  return AVANT.exec(nom)?.[1] ?? null;
}

/** Le chef : rang « chef » forcé, sinon le superviseur s'il est membre, sinon le premier chef-projet. */
export function chefArbre(membres: MembreArbre[], superviseur: string | null | undefined): MembreArbre | null {
  const tri = [...membres].sort((a, b) => a.id - b.id);
  return tri.find((m) => m.rang === 'chef')
    ?? (superviseur ? tri.find((m) => m.nom === superviseur) : undefined)
    ?? tri.find((m) => m.profil_id === 'chef-projet')
    ?? null;
}

/**
 * Arbre d'UNE équipe (pur). `parent` = nom d'une session de la même équipe (ignoré si absent, soi-même ou cycle) ;
 * `rang` = groupe forcé. Les anciennes sessions renouvelées sont rattachées (par leur id) à la session courante de même nom ;
 * celles sans suivante sont écartées (pas de pollution de l'arbre).
 */
export function arbreEquipe(equipe: string | null, membresBruts: MembreArbre[], superviseur?: string | null, anciennes: AncienneArbre[] = []): ArbreEquipe {
  const cleEq = equipe ?? '';
  // Un nom en double (chef renouvelé dont l'ancienne n'est pas encore archivée côté client) : on garde l'id le plus grand,
  // sinon l'index par nom mélange deux nœuds et peut fabriquer un cycle (récursion infinie à l'affichage).
  const dernier = new Map<string, MembreArbre>();
  for (const m of membresBruts) { const d = dernier.get(m.nom); if (!d || m.id > d.id) dernier.set(m.nom, m); }
  const membres = [...dernier.values()].sort((a, b) => a.id - b.id);
  const parNom = new Map(membres.map((m) => [m.nom, m]));
  const anc = new Map<string, number[]>();
  for (const a of [...anciennes].sort((x, y) => y.id - x.id)) {
    const b = baseRenouvelee(a.nom);
    if (b && parNom.has(b)) anc.set(b, [...(anc.get(b) ?? []), a.id]);
  }
  const noeudSession = (m: MembreArbre): Extract<Noeud, { type: 'session' }> =>
    ({ type: 'session', cle: `${cleEq}/s:${m.nom}`, id: m.id, nom: m.nom, enfants: [], anciennes: anc.get(m.nom) ?? [] });

  // Hors équipe : liste à plat, sans chef ni groupes.
  if (equipe == null) return { equipe: null, cle: cleEq, chef: null, noeuds: membres.map(noeudSession) };

  const chef = chefArbre(membres, superviseur);
  // Parent effectif : nommé, membre de l'équipe, pas soi-même, sans cycle (on remonte la chaîne).
  const parentDe = (m: MembreArbre): string | null => {
    const p = m.parent && m.parent !== m.nom && parNom.has(m.parent) ? m.parent : null;
    if (!p) return null;
    const vus = new Set([m.nom]);
    let x: string | null = p;
    while (x) {
      if (vus.has(x)) return null;
      vus.add(x);
      const mx = parNom.get(x);
      x = mx?.parent && mx.parent !== mx.nom && parNom.has(mx.parent) ? mx.parent : null;
    }
    return p;
  };
  const noeuds = new Map(membres.map((m) => [m.nom, noeudSession(m)]));
  const groupes = new Map<Groupe, Extract<Noeud, { type: 'groupe' }>>();
  const groupe = (g: Groupe) => {
    let n = groupes.get(g);
    if (!n) { n = { type: 'groupe', cle: `${cleEq}/g:${g}`, groupe: g, libelle: LIBELLE_GROUPE[g], enfants: [] }; groupes.set(g, n); }
    return n;
  };
  for (const m of membres) {
    if (chef && m.id === chef.id) continue;
    const p = parentDe(m);
    // Un parent qui est le chef : directement sous lui ; un autre parent : sous cette session.
    if (p) { noeuds.get(p)!.enfants.push(noeuds.get(m.nom)!); continue; }
    const g: Groupe = (GROUPES as readonly string[]).includes(m.rang ?? '') ? (m.rang as Groupe) : GROUPE_DE_ROLE[m.profil_id ?? ''] ?? 'autres';
    groupe(g).enfants.push(noeuds.get(m.nom)!);
  }
  const blocs: Noeud[] = GROUPES.filter((g) => groupes.has(g)).map((g) => groupes.get(g)!);
  if (chef) {
    const c = noeuds.get(chef.nom)!;
    // Le chef garde d'abord ses rattachements directs, puis les groupes.
    c.enfants.push(...blocs);
    return { equipe, cle: cleEq, chef: chef.id, noeuds: [c] };
  }
  return { equipe, cle: cleEq, chef: null, noeuds: blocs };
}

/** Nombre de sessions sous un nœud (lui compris pour une session). */
export function compterSessions(n: Noeud): number {
  return (n.type === 'session' ? 1 : 0) + n.enfants.reduce((a, e) => a + compterSessions(e), 0);
}
