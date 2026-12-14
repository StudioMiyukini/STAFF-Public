/*
 * @id     staff.veilleur
 * @do     detecter_blocages_et_graduer_les_relances
 * @role   supervision
 * @layer  domaine
 * @human  Staff : veilleur déterministe (sans LLM) — détecte tâches bloquées, sessions au repos avec une tâche ouverte, messages restés en file, sessions arrêtées avec du travail, dépendances levées ; gradue relance → digest au chef → humain ; dédoublonne par clé d'état ; battement d'équipe si l'état a changé. Pur, testé ; guet d'équipe dédoublonné (« tout est fait », « équipe figée depuis N min »), texte du sitrep, mode nuit d'équipe (délais multipliés, notification seulement si critique).
 */

import { arretHumain } from './arrets';
import { enNuit } from './protocole';

// ───────────────────────── Réglages ─────────────────────────
/** `fige_min` : tour figé = session au travail sans AUCUN événement depuis N minutes (défaut 20). */
/**
 * Réglages d'ÉQUIPE seulement (ST-4, ST-6) : `equipe_figee_min` (alerte « équipe figée » : aucune session au travail ni aucun
 * événement depuis N min alors que des tâches sont ouvertes ; 0 = jamais ; 30 par défaut), `alerte_fait` (alerte « tout est fait »,
 * vrai par défaut), `sitrep_min` (point périodique au superviseur et à principal ; 0 = jamais), `nuit` (mode nuit de l'équipe).
 */
export interface ReglagesVeille {
  actif: boolean; inactivite_min: number; relance_min: number; battement_min: number; fige_min?: number;
  equipe_figee_min?: number; alerte_fait?: boolean; sitrep_min?: number; nuit?: NuitVeille | null;
}
export type ReglagesPartiels = Partial<ReglagesVeille>;
export const VEILLE_DEFAUT = { inactivite_min: 5, relance_min: 5, battement_min: 0, fige_min: 20, equipe_figee_min: 30, sitrep_min: 0 } as const;

/**
 * Mode nuit d'une équipe (ST-6) : de `debut` à `fin` (heure de Paris, plage qui peut passer minuit), les délais du veilleur sont
 * multipliés par `facteur`, et une notification humaine ne part que selon `push` : `critique` (incidents critiques seulement),
 * `aucun`, ou `tout`. Le reste est tracé sans être poussé.
 */
export interface NuitVeille { debut: string; fin: string; facteur: number; push: 'critique' | 'tout' | 'aucun' }
export const NUIT_DEFAUT: NuitVeille = { debut: '00:00', fin: '06:00', facteur: 2, push: 'critique' };
const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
export function normaliserNuitVeille(v: unknown): NuitVeille | null {
  if (v === null || v === undefined || v === false) return null;
  if (v === true) return { ...NUIT_DEFAUT };
  if (typeof v !== 'object' || Array.isArray(v)) throw new Error('veille.nuit : objet { debut, fin, facteur, push } attendu');
  const o = v as Record<string, unknown>;
  const debut = o.debut === undefined ? NUIT_DEFAUT.debut : String(o.debut);
  const fin = o.fin === undefined ? NUIT_DEFAUT.fin : String(o.fin);
  if (!HM.test(debut) || !HM.test(fin)) throw new Error('veille.nuit : debut et fin au format HH:MM');
  const f = Number(o.facteur ?? NUIT_DEFAUT.facteur);
  const facteur = Number.isFinite(f) ? Math.min(10, Math.max(1, Math.round(f * 10) / 10)) : NUIT_DEFAUT.facteur;
  const push = o.push === undefined ? NUIT_DEFAUT.push : String(o.push);
  if (push !== 'critique' && push !== 'tout' && push !== 'aucun') throw new Error('veille.nuit.push : critique, tout ou aucun');
  return { debut, fin, facteur, push };
}
/** La nuit de l'équipe est-elle en cours à `hm` (HH:MM, Paris) ? Pur. */
export function nuitActive(n: NuitVeille | null | undefined, hm: string): boolean {
  return !!n && enNuit({ de: n.debut, a: n.fin }, hm);
}
/** Réglages de nuit : délais multipliés (relance, inactivité, tour figé, équipe figée). Pur. */
export function appliquerNuit(r: ReglagesVeille, facteur: number): ReglagesVeille {
  const x = (v: number | undefined) => (v === undefined ? v : Math.round(v * facteur));
  return { ...r, inactivite_min: x(r.inactivite_min)!, relance_min: x(r.relance_min)!, fige_min: x(r.fige_min ?? VEILLE_DEFAUT.fige_min),
    equipe_figee_min: r.equipe_figee_min ? x(r.equipe_figee_min) : r.equipe_figee_min };
}
/** Incidents critiques (poussés même la nuit en mode `critique`) : session arrêtée par le système avec du travail, tour figé, équipe figée, tout est fait. */
export const INCIDENTS_CRITIQUES = new Set<string>(['arret', 'fige', 'equipe_figee', 'equipe_fait']);
/** Une notification humaine de ce type d'incident part-elle maintenant ? Pur. */
export function notificationPermise(type: string, nuit: NuitVeille | null | undefined, enNuitMaintenant: boolean): boolean {
  if (!nuit || !enNuitMaintenant || nuit.push === 'tout') return true;
  return nuit.push === 'critique' && INCIDENTS_CRITIQUES.has(type);
}

const entier = (v: unknown, min: number, max: number, defaut: number): number => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= min && n <= max ? n : defaut;
};

/** Normalise un bloc `veille` saisi (studio.json, API) : seules les clés connues, bornées ; le reste est ignoré. */
export function normaliserVeille(v: unknown): ReglagesPartiels | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'object' || Array.isArray(v)) throw new Error('veille : objet { actif, inactivite_min, relance_min, battement_min } attendu');
  const o = v as Record<string, unknown>;
  const r: ReglagesPartiels = {};
  if (o.actif !== undefined) r.actif = o.actif === true;
  if (o.inactivite_min !== undefined) r.inactivite_min = entier(o.inactivite_min, 1, 240, VEILLE_DEFAUT.inactivite_min);
  if (o.relance_min !== undefined) r.relance_min = entier(o.relance_min, 1, 240, VEILLE_DEFAUT.relance_min);
  if (o.fige_min !== undefined) r.fige_min = entier(o.fige_min, 5, 480, VEILLE_DEFAUT.fige_min);
  // 0 = pas de battement ; sinon 5 min au moins (économie de tokens).
  if (o.battement_min !== undefined) { const b = entier(o.battement_min, 0, 1440, 0); r.battement_min = b > 0 && b < 5 ? 5 : b; }
  if (o.equipe_figee_min !== undefined) { const b = entier(o.equipe_figee_min, 0, 1440, VEILLE_DEFAUT.equipe_figee_min); r.equipe_figee_min = b > 0 && b < 5 ? 5 : b; }
  if (o.alerte_fait !== undefined) r.alerte_fait = o.alerte_fait !== false;
  // Sitrep : 0 = jamais ; sinon 15 min au moins.
  if (o.sitrep_min !== undefined) { const b = entier(o.sitrep_min, 0, 1440, 0); r.sitrep_min = b > 0 && b < 15 ? 15 : b; }
  if (o.nuit !== undefined) r.nuit = normaliserNuitVeille(o.nuit);
  return r;
}

/** Réglages effectifs : défauts ⊕ équipe ⊕ session. Actif par défaut seulement si l'équipe a un chef. */
export function reglagesVeille(equipe: ReglagesPartiels | null | undefined, session: ReglagesPartiels | null | undefined, aUnChef: boolean): ReglagesVeille {
  const e = equipe ?? {}, s = session ?? {};
  return {
    actif: (s.actif ?? e.actif ?? aUnChef) === true && aUnChef,
    inactivite_min: s.inactivite_min ?? e.inactivite_min ?? VEILLE_DEFAUT.inactivite_min,
    relance_min: s.relance_min ?? e.relance_min ?? VEILLE_DEFAUT.relance_min,
    battement_min: e.battement_min ?? VEILLE_DEFAUT.battement_min,
    fige_min: s.fige_min ?? e.fige_min ?? VEILLE_DEFAUT.fige_min,
    // Réglages d'équipe seulement (une session ne les change pas).
    equipe_figee_min: e.equipe_figee_min ?? VEILLE_DEFAUT.equipe_figee_min,
    alerte_fait: e.alerte_fait ?? true,
    sitrep_min: e.sitrep_min ?? VEILLE_DEFAUT.sitrep_min,
    nuit: e.nuit ?? null,
  };
}

/** Tâche attendue citée dans un texte de blocage : « attend T30 » d'abord, sinon le premier « Tn » autre que la tâche elle-même. Pur. */
export function attendueDans(texte: string, soi: number): number | null {
  const m = /\batten[dt]s?\s+(?:la\s+)?T(\d+)\b/i.exec(texte);
  if (m && Number(m[1]) !== soi) return Number(m[1]);
  for (const x of texte.matchAll(/\bT(\d+)\b/g)) if (Number(x[1]) !== soi) return Number(x[1]);
  return null;
}

// ───────────────────────── Photographie de l'équipe ─────────────────────────
export interface SessionVue {
  nom: string; etat: string; vivante: boolean; occupe: boolean;
  /** Dans sa plage de nuit, mode manuel (quota), quota ≥ 90 %, ou budget dépassé : on n'y touche pas pour l'instant. */
  dort: boolean; manuel: boolean; budget_depasse: boolean;
  /** Dernier événement de la session (ms), hors interventions du veilleur. */
  activite: number;
  /** Messages non livrés (« émis ») hors basse priorité, et le plus ancien. */
  en_file: number; plus_vieux_en_file?: { id: number; depuis: number } | null;
  reglages: ReglagesVeille;
  /** Origine du dernier arrêt ou de la dernière pause (humain, budget, rotation, plafond…) ; absente = humaine. */
  arret_origine?: string | null;
}
export interface TacheVue { id: number; titre: string; etat: string; assigne: string | null; createur: string; attend: number | null; bloquee_le: number | null; maj_le: number }

export const TACHE_OUVERTE = new Set(['a_faire', 'en_cours', 'bloquee']);
export type TypeAnomalie = 'bloquee' | 'inactive' | 'file' | 'arret' | 'dependance' | 'fige';
export interface Anomalie {
  /** Clé d'état : une même clé ne déclenche jamais deux fois le même niveau. */
  cle: string; type: TypeAnomalie;
  /** Session concernée (ses réglages s'appliquent). */
  session: string; tache?: number;
  /** Début de l'état anormal (ms). */
  depuis: number;
  /** Destinataire de la relance (niveau 1) ; null = pas de relance possible, on passe au digest. */
  cible: string | null;
  /** Relance d'une ligne ; null pour « relivrer » (messages en file : on retente la livraison, sans nouveau texte). */
  relance: string | null;
  /** Ligne du digest (chef) et de la notification humaine. */
  ligne: string;
}

const MIN = 60_000;
const mn = (ms: number) => Math.max(0, Math.round(ms / MIN));
const court = (t: string, n = 60) => { const x = t.replace(/\s+/g, ' ').trim(); return x.length <= n ? x : x.slice(0, n - 1) + '…'; };

/** État lisible d'une session pour un digest : « au repos depuis 9 min », « au travail », « en erreur »… */
export function etatLisible(s: SessionVue | undefined, maintenant: number): string {
  if (!s) return 'introuvable';
  if (s.vivante && s.occupe) return 'au travail';
  if (s.vivante) return `au repos depuis ${mn(maintenant - s.activite)} min`;
  return s.etat === 'pause' ? 'en pause' : s.etat === 'erreur' ? 'en erreur' : s.etat === 'budget' ? 'budget atteint' : s.etat;
}

/**
 * Détection (pure). Ne signale rien pour une session qui dort (nuit, quota) : son silence est normal.
 * Messages « non traités » = restés « émis » (jamais livrés) : un message livré fait partie d'un tour de la session.
 */
export function detecter(sessions: SessionVue[], taches: TacheVue[], maintenant: number): Anomalie[] {
  const parNom = new Map(sessions.map((s) => [s.nom, s]));
  const parId = new Map(taches.map((t) => [t.id, t]));
  const out: Anomalie[] = [];
  const attendOuverte = (t: TacheVue) => { const d = t.attend ? parId.get(t.attend) : undefined; return !!d && TACHE_OUVERTE.has(d.etat); };

  for (const t of taches) {
    const a = t.assigne ? parNom.get(t.assigne) : undefined;
    if (!a || !TACHE_OUVERTE.has(t.etat) || a.dort || !a.reglages.actif) continue;
    const dep = t.attend ? parId.get(t.attend) : undefined;
    // Dépendance levée : la tâche attendue est faite, on prévient celui qui attend (une fois).
    if (dep && dep.etat === 'faite') {
      out.push({ cle: `dep:T${t.id}:T${dep.id}`, type: 'dependance', session: a.nom, tache: t.id, depuis: dep.maj_le, cible: a.nom,
        relance: `[veilleur] T${dep.id}${dep.assigne ? ` (${dep.assigne})` : ''} est faite : ta T${t.id} peut reprendre.`,
        ligne: `T${t.id} ${a.nom} : T${dep.id} faite, reprise possible` });
      continue;
    }
    if (t.etat === 'bloquee') {
      const debut = t.bloquee_le ?? t.maj_le;
      const qui = dep?.assigne ? parNom.get(dep.assigne) : undefined;
      const attente = dep ? `attend T${dep.id}${dep.assigne ? ' ' + dep.assigne : ''}${qui ? ', ' + etatLisible(qui, maintenant) : ''}` : 'sans dépendance déclarée';
      // Relance : à celui dont on attend la tâche ; sinon au créateur de la tâche (souvent le chef).
      const cible = dep && dep.assigne && TACHE_OUVERTE.has(dep.etat) && dep.assigne !== a.nom ? dep.assigne : t.createur !== 'humain' && t.createur !== a.nom ? t.createur : null;
      const relance = cible === dep?.assigne && dep
        ? `[veilleur] T${t.id} (${a.nom}) attend ta T${dep.id} depuis ${mn(maintenant - debut)} min : livre-la, ou dis-lui où tu en es.`
        : `[veilleur] T${t.id} (${a.nom}) est bloquée depuis ${mn(maintenant - debut)} min : débloque, réassigne ou coupe.`;
      out.push({ cle: `bloque:T${t.id}:${debut}`, type: 'bloquee', session: a.nom, tache: t.id, depuis: debut, cible, relance,
        ligne: `T${t.id} ${a.nom} bloqué ${mn(maintenant - debut)} min (${attente})` });
    }
  }

  for (const s of sessions) {
    if (s.dort || !s.reglages.actif) continue;
    const ouvertes = taches.filter((t) => t.assigne === s.nom && TACHE_OUVERTE.has(t.etat)).sort((x, y) => x.id - y.id);
    // Tour figé : au travail, mais plus AUCUN événement depuis `fige_min` (une attente de permission n'est pas figée).
    const fige = s.reglages.fige_min ?? VEILLE_DEFAUT.fige_min;
    if (s.vivante && s.occupe && s.etat !== 'permission' && maintenant - s.activite >= fige * MIN) {
      out.push({ cle: `fige:${s.nom}:${s.activite}`, type: 'fige', session: s.nom, depuis: s.activite, cible: s.nom,
        relance: `[veilleur] ton tour ne produit plus rien depuis ${mn(maintenant - s.activite)} min : termine ce que tu fais ou abandonne la commande bloquée, puis rends compte.`,
        ligne: `${s.nom} : tour figé, aucun événement depuis ${mn(maintenant - s.activite)} min` });
      continue;
    }
    // Session vivante qui a des messages jamais livrés alors qu'elle ne travaille pas : on retente la livraison.
    if (s.vivante && !s.occupe && s.plus_vieux_en_file) {
      out.push({ cle: `file:${s.nom}:#${s.plus_vieux_en_file.id}`, type: 'file', session: s.nom, depuis: s.plus_vieux_en_file.depuis, cible: s.nom, relance: null,
        ligne: `${s.nom} : ${s.en_file} message(s) non livré(s) depuis ${mn(maintenant - s.plus_vieux_en_file.depuis)} min (#${s.plus_vieux_en_file.id})` });
      continue;
    }
    // Au repos avec du travail : tâches ouvertes qui n'attendent pas une autre tâche encore ouverte (et pas bloquées).
    const actives = ouvertes.filter((t) => t.etat !== 'bloquee' && !attendOuverte(t));
    if (s.vivante && !s.occupe && s.en_file === 0 && actives.length) {
      const ids = actives.map((t) => `T${t.id}`);
      const t0 = actives[0];
      out.push({ cle: `inactif:${s.nom}:${actives.map((t) => `${t.id}${t.etat[0]}`).join(',')}`, type: 'inactive', session: s.nom, tache: t0.id, depuis: s.activite, cible: s.nom,
        relance: `[veilleur] ${ids.join(', ')} ${ids.length > 1 ? 'te sont assignées' : "t'est assignée"}, rien depuis ${mn(maintenant - s.activite)} min : avance, clos (>> ${ids[0]} fait: …) ou signale (>> ${ids[0]} bloque: attend Tn).`,
        ligne: `${ids.join(', ')} ${s.nom} au repos depuis ${mn(maintenant - s.activite)} min sans clore (« ${court(t0.titre, 50)} »)` });
      continue;
    }
    // Arrêtée par le système (erreur, budget, limite ; ou arrêt/pause NON humain : plafond, rotation, processus…) alors qu'elle
    // a du travail : on ne la réveille pas, on prévient. Un arrêt humain (bouton, pause générale) n'est jamais signalé.
    const arretSysteme = ['erreur', 'budget', 'limite_usage'].includes(s.etat) || (['arretee', 'pause'].includes(s.etat) && !arretHumain(s.arret_origine));
    if (!s.vivante && arretSysteme && ouvertes.length) {
      const ids = ouvertes.map((t) => `T${t.id}`);
      out.push({ cle: `arret:${s.nom}:${s.etat}:${ids.join(',')}`, type: 'arret', session: s.nom, tache: ouvertes[0].id, depuis: s.activite, cible: null, relance: null,
        ligne: `${s.nom} ${etatLisible(s, maintenant)}${['arretee', 'pause'].includes(s.etat) ? ` (${s.arret_origine})` : ''} avec ${ids.join(', ')} ouverte(s)` });
    }
  }
  return out;
}

// ───────────────────────── Graduation ─────────────────────────
/** Ce que le veilleur a déjà fait pour une clé : niveau le plus haut et son heure. 1 relance, 2 digest, 3 humain. */
export interface Fait { niveau: number; ts: number; /** Heure de la relance (niveau 1), si elle a eu lieu. */ ts1?: number | null }
export type Joignable = 'oui' | 'plus_tard' | 'jamais';
export interface Action { cle: string; niveau: 1 | 2 | 3; type: 'relance' | 'relivrer' | 'digest' | 'humain' | 'interrompre'; cible: string | null; texte: string; anomalie: Anomalie }

export interface ContextePlan {
  maintenant: number;
  /** Chef (superviseur) de l'équipe. */
  chef: string | null;
  /** Une session peut-elle recevoir un message du veilleur sans être réveillée ? (vivante : oui ; nuit, quota : plus tard ; arrêtée : jamais). */
  joignable: (nom: string) => Joignable;
  reglages: (nom: string) => ReglagesVeille;
  /** Dernière activité d'une session (ms) : une activité repousse l'escalade (« rien ne bouge »). */
  activite: (nom: string) => number;
}

/**
 * Planification (pure) : au plus une action par anomalie et par passage. Niveau 1 : relance courte à la cible ;
 * niveau 2 (si rien ne bouge pendant `relance_min`) : digest au chef ; niveau 3 : notification humaine.
 * Une cible injoignable fait passer au niveau suivant ; une cible qui dort reporte (rien n'est consommé).
 */
export function planifier(anomalies: Anomalie[], faits: Map<string, Fait>, ctx: ContextePlan): Action[] {
  const actions: Action[] = [];
  for (const a of anomalies) {
    const r = ctx.reglages(a.session);
    if (!r.actif) continue;
    const f = faits.get(a.cle);
    const niveau = f?.niveau ?? 0;
    if (niveau >= 3) continue;
    if (a.type === 'dependance') {
      // Information sans escalade : une fois, dès qu'elle est joignable.
      if (niveau === 0 && a.cible && a.relance && ctx.joignable(a.cible) !== 'plus_tard') actions.push({ cle: a.cle, niveau: 1, type: 'relance', cible: a.cible, texte: a.relance, anomalie: a });
      continue;
    }
    if (a.type === 'fige') {
      // Tour figé : 1 relance (lue à la fin du tour ou par le hook), 2 interruption du tour, 3 digest au chef + humain.
      // La clé porte l'heure du dernier événement : toute activité repart de zéro.
      const j = a.cible ? ctx.joignable(a.cible) : 'jamais';
      if (j === 'plus_tard') continue;
      if (niveau > 0 && ctx.maintenant - Math.max(f!.ts, ctx.activite(a.session)) < r.relance_min * MIN) continue;
      if (niveau === 0 && j === 'oui' && a.relance) actions.push({ cle: a.cle, niveau: 1, type: 'relance', cible: a.cible, texte: a.relance, anomalie: a });
      else if (niveau <= 1 && j === 'oui') actions.push({ cle: a.cle, niveau: 2, type: 'interrompre', cible: a.cible, texte: `tour interrompu (${a.ligne})`, anomalie: a });
      else actions.push({ cle: a.cle, niveau: 3, type: 'humain', cible: null, texte: a.ligne, anomalie: a });
      continue;
    }
    if (niveau === 0) {
      if (ctx.maintenant - a.depuis < r.inactivite_min * MIN) continue;
      const j = a.cible ? ctx.joignable(a.cible) : 'jamais';
      if (j === 'plus_tard') continue;
      if (j === 'oui' && a.cible) { actions.push({ cle: a.cle, niveau: 1, type: a.relance ? 'relance' : 'relivrer', cible: a.cible, texte: a.relance ?? '', anomalie: a }); continue; }
    } else {
      // « Rien ne bouge » : la période court depuis la dernière intervention ou la dernière activité de la session concernée.
      const repere = Math.max(f!.ts, a.type === 'inactive' || a.type === 'file' ? ctx.activite(a.session) : 0);
      if (ctx.maintenant - repere < r.relance_min * MIN) continue;
    }
    // Inactivité : l'humain n'est dérangé que si la session n'a plus rien fait depuis la relance (muette, comme le designer de rep2) ;
    // une session qui a répondu mais reste au repos (elle attend une heure, une livraison) s'arrête au digest du chef.
    const repondu = a.type === 'inactive' && !!f?.ts1 && ctx.activite(a.session) > f.ts1;
    // Niveau 2 (digest au chef), sauf si le chef est la session concernée ou la cible déjà relancée : alors l'humain.
    if (niveau < 2) {
      const chef = ctx.chef;
      const jc = chef && chef !== a.session && chef !== a.cible ? ctx.joignable(chef) : 'jamais';
      if (jc === 'plus_tard') continue;
      if (jc === 'oui') { actions.push({ cle: a.cle, niveau: 2, type: 'digest', cible: chef, texte: a.ligne, anomalie: a }); continue; }
    }
    if (repondu) continue;
    actions.push({ cle: a.cle, niveau: 3, type: 'humain', cible: null, texte: a.ligne, anomalie: a });
  }
  return actions;
}

/** Digest compact au chef : quelques lignes, une par blocage. */
export function texteDigest(equipe: string, lignes: string[]): string {
  return `[veilleur] ${equipe}, sans progrès après relance :\n${lignes.slice(0, 8).map((l) => `- ${l}`).join('\n')}${lignes.length > 8 ? `\n- … et ${lignes.length - 8} autre(s)` : ''}\nArbitre (relance, réassigne ou coupe) ; ne réponds pas au veilleur.`;
}

// ───────────────────────── Battement de cœur ─────────────────────────
export interface Signature { taches: Record<string, string>; pieces: number }
export function signatureEquipe(taches: Array<Pick<TacheVue, 'id' | 'etat'>>, pieces: number): Signature {
  const t: Record<string, string> = {};
  for (const x of [...taches].sort((a, b) => a.id - b.id)) t[`T${x.id}`] = x.etat;
  return { taches: t, pieces };
}
const ETAT_COURT: Record<string, string> = { faite: 'faite', bloquee: 'bloquée', en_cours: 'en cours', a_faire: 'ouverte' };
/** Digest du battement : changements depuis le précédent, ou null si rien n'a changé (aucun message alors). */
export function texteBattement(avant: Signature, apres: Signature, assignes: Record<string, string | null>, minutes: number): string | null {
  const ch: string[] = [];
  for (const [id, e] of Object.entries(apres.taches)) {
    if (avant.taches[id] === e) continue;
    const qui = assignes[id] ? ` ${assignes[id]}` : '';
    ch.push(avant.taches[id] === undefined ? `${id} ${e === 'faite' ? 'créée et faite' : 'nouvelle'}${qui}` : `${id} ${ETAT_COURT[e] ?? e}${qui}`);
  }
  const livres = apres.pieces - avant.pieces;
  if (livres > 0) ch.push(`${livres} fichier(s) montré(s)`);
  if (!ch.length) return null;
  const ouvertes = Object.values(apres.taches).filter((e) => TACHE_OUVERTE.has(e)).length;
  return `[veilleur] point ${minutes} min : ${ch.slice(0, 10).join(' ; ')}${ch.length > 10 ? ' ; …' : ''}. Ouvertes : ${ouvertes}.`;
}

// ───────────────────────── Guet d'équipe (ST-4) ─────────────────────────
/**
 * Alerte d'équipe dédoublonnée, intégrée depuis le guet de la répétition (rep-studio/outils/guet.mts) :
 * - `equipe_fait` : l'équipe a des tâches et elles sont toutes faites, personne n'est au travail (clé = dernière tâche et nombre :
 *   une nouvelle tâche faite redonne une alerte, jamais deux fois pour le même état) ;
 * - `equipe_figee` : des tâches sont ouvertes, personne n'est au travail et aucune session n'a produit d'événement depuis
 *   `equipe_figee_min` (clé = dernière activité : la moindre activité réarme). Une équipe dont toutes les sessions dorment est ignorée.
 */
export interface AlerteEquipe { type: 'equipe_fait' | 'equipe_figee'; cle: string; ligne: string; relance: string; ouvertes: number[] }
export function guetEquipe(equipe: string, sessions: SessionVue[], taches: TacheVue[], maintenant: number, r: Pick<ReglagesVeille, 'equipe_figee_min' | 'alerte_fait'>): AlerteEquipe | null {
  if (!sessions.length) return null;
  const noms = new Set(sessions.map((s) => s.nom));
  const siennes = taches.filter((t) => t.assigne && noms.has(t.assigne));
  if (!siennes.length || sessions.some((s) => s.vivante && s.occupe)) return null;
  const ouvertes = siennes.filter((t) => TACHE_OUVERTE.has(t.etat)).map((t) => t.id).sort((a, b) => a - b);
  if (!ouvertes.length) {
    if (r.alerte_fait === false) return null;
    const derniere = Math.max(...siennes.map((t) => t.id));
    return { type: 'equipe_fait', cle: `equipe_fait:${equipe}:T${derniere}:${siennes.length}`, ouvertes,
      ligne: `${equipe} : TOUT EST FAIT (${siennes.length} tâche(s), dernière T${derniere})`,
      relance: `[veilleur] toutes les tâches de ${equipe} sont faites : planifie la suite (objectifs restants, nouvelles tâches) ou déclare la fin.` };
  }
  const seuil = r.equipe_figee_min ?? VEILLE_DEFAUT.equipe_figee_min;
  if (!seuil || sessions.every((s) => s.dort)) return null;
  const derniere = Math.max(...sessions.map((s) => s.activite || 0));
  if (maintenant - derniere < seuil * MIN) return null;
  const ids = ouvertes.slice(0, 8).map((t) => `T${t}`).join(', ') + (ouvertes.length > 8 ? '…' : '');
  return { type: 'equipe_figee', cle: `equipe_figee:${equipe}:${derniere}`, ouvertes,
    ligne: `${equipe} : FIGÉE depuis ${mn(maintenant - derniere)} min (personne au travail, ${ouvertes.length} tâche(s) ouverte(s) : ${ids})`,
    relance: `[veilleur] ${equipe} est figée depuis ${mn(maintenant - derniere)} min avec ${ouvertes.length} tâche(s) ouverte(s) (${ids}) : relance, réassigne ou coupe.` };
}

/**
 * Sitrep (ST-4) : point compact d'une équipe pour le superviseur et principal. `depuis` = heure du sitrep précédent (tâches faites
 * depuis). `extra` : ligne libre (quota). Pur.
 */
export function texteSitrep(equipe: string, sessions: SessionVue[], taches: TacheVue[], maintenant: number, depuis: number, hm: string, extra = ''): string {
  const noms = new Set(sessions.map((s) => s.nom));
  const siennes = taches.filter((t) => t.assigne && noms.has(t.assigne));
  const ouvertes = siennes.filter((t) => TACHE_OUVERTE.has(t.etat));
  const bloquees = ouvertes.filter((t) => t.etat === 'bloquee').length;
  const faites = siennes.filter((t) => t.etat === 'faite' && t.maj_le > depuis).length;
  const travail = sessions.filter((s) => s.vivante && s.occupe).length, repos = sessions.filter((s) => s.vivante && !s.occupe).length;
  const arretees = sessions.filter((s) => !s.vivante);
  const tete = `[sitrep] ${equipe} ${hm} — ${sessions.length} session(s) : ${travail} au travail, ${repos} au repos, ${arretees.length} arrêtée(s)`
    + `${arretees.length ? ` (${arretees.slice(0, 4).map((s) => `${s.nom} ${s.etat}`).join(', ')}${arretees.length > 4 ? '…' : ''})` : ''}. `
    + `Tâches : ${ouvertes.length} ouverte(s)${bloquees ? ` dont ${bloquees} bloquée(s)` : ''}, ${faites} faite(s) depuis le dernier point.${extra ? ' ' + extra : ''}`;
  const lignes = sessions.slice(0, 14).map((s) => {
    const mes = ouvertes.filter((t) => t.assigne === s.nom).map((t) => `T${t.id}${t.etat === 'bloquee' ? '⛔' : ''}`);
    return `- ${s.nom} : ${etatLisible(s, maintenant)}${mes.length ? ` · ${mes.slice(0, 6).join(' ')}${mes.length > 6 ? '…' : ''}` : ''}`;
  });
  return `${tete}\n${lignes.join('\n')}`;
}

// ───────────────────────── Renouvellement automatique (niveau 4) ─────────────────────────
/**
 * Objectif déclaré (équipe ou session) : la session est renouvelée tant qu'il en reste un non coché,
 * ou tant qu'une tâche ouverte lui est assignée. Format retenu (simple, déterministe, sans lecture de fichier) :
 * `objectifs: [{ id, texte, fait }]` dans studio.json ou l'API ; on coche par l'API (`POST …/objectifs/:id`).
 */
export interface Objectif { id: string; texte: string; fait: boolean }
export interface PolitiqueRenouvellement {
  actif: boolean;
  /** Renouvellements au plus par session sur 24 h glissantes. */
  max_par_jour: number;
  /** Plafond de tokens équivalents consommés par l'équipe sur 24 h glissantes (sessions archivées comprises) ; 0 = pas de plafond. */
  plafond_tokens_equipe: number;
  /** Attente de base entre deux renouvellements d'une même session ; doublée à chaque renouvellement des 24 h (10, 20, 40 min…). */
  attente_min: number;
  /** Délai de grâce après l'arrêt (laisser l'humain ou le chef réagir). */
  delai_min: number;
  objectifs: Objectif[];
}
export type PolitiquePartielle = Partial<PolitiqueRenouvellement>;
/** Défauts proposés : 3 / jour, 4 M tokens par équipe sur 24 h, attente 10 min doublée, grâce 5 min. Inactif tant qu'on ne l'active pas. */
export const RENOUV_DEFAUT = { max_par_jour: 3, plafond_tokens_equipe: 4_000_000, attente_min: 10, delai_min: 5 } as const;

function normaliserObjectifs(v: unknown): Objectif[] {
  if (!Array.isArray(v)) throw new Error('objectifs : liste [{ id, texte, fait }] attendue');
  const vus = new Set<string>();
  return v.slice(0, 50).map((o, i) => {
    if (typeof o === 'string') o = { texte: o };
    if (!o || typeof o !== 'object') throw new Error(`objectifs[${i}] : objet { id, texte, fait } attendu`);
    const x = o as Record<string, unknown>;
    const texte = String(x.texte ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!texte) throw new Error(`objectifs[${i}] : texte vide`);
    let id = String(x.id ?? `o${i + 1}`).toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40) || `o${i + 1}`;
    while (vus.has(id)) id = `${id}-${i + 1}`;
    vus.add(id);
    return { id, texte, fait: x.fait === true };
  });
}

/** Normalise un bloc `auto_renouvellement` saisi (studio.json, API) : clés connues, bornées ; null efface. */
export function normaliserRenouvellement(v: unknown): PolitiquePartielle | null {
  if (v === null || v === undefined) return null;
  if (typeof v !== 'object' || Array.isArray(v)) throw new Error('auto_renouvellement : objet { actif, max_par_jour, plafond_tokens_equipe, attente_min, delai_min, objectifs } attendu');
  const o = v as Record<string, unknown>;
  const r: PolitiquePartielle = {};
  if (o.actif !== undefined) r.actif = o.actif === true;
  if (o.max_par_jour !== undefined) r.max_par_jour = entier(o.max_par_jour, 0, 24, RENOUV_DEFAUT.max_par_jour);
  if (o.plafond_tokens_equipe !== undefined) r.plafond_tokens_equipe = entier(o.plafond_tokens_equipe, 0, 1_000_000_000, RENOUV_DEFAUT.plafond_tokens_equipe);
  // Politique active sans plafond de tokens : refusée (le renouvellement automatique est toujours borné).
  if (r.actif === true && r.plafond_tokens_equipe === 0) throw new Error('auto_renouvellement : plafond_tokens_equipe 0 (sans plafond) refusé quand la politique est active');
  if (o.attente_min !== undefined) r.attente_min = entier(o.attente_min, 1, 720, RENOUV_DEFAUT.attente_min);
  if (o.delai_min !== undefined) r.delai_min = entier(o.delai_min, 0, 720, RENOUV_DEFAUT.delai_min);
  if (o.objectifs !== undefined) r.objectifs = normaliserObjectifs(o.objectifs);
  return r;
}

/**
 * Politique effective : défauts ⊕ équipe ⊕ session. Inactive par défaut. Le plafond de tokens est celui de l'équipe
 * (une session ne peut pas le relever). Objectifs : ceux de l'équipe puis ceux de la session.
 */
export function politiqueRenouvellement(equipe: PolitiquePartielle | null | undefined, session: PolitiquePartielle | null | undefined): PolitiqueRenouvellement {
  const e = equipe ?? {}, s = session ?? {};
  return {
    actif: (s.actif ?? e.actif ?? false) === true,
    max_par_jour: s.max_par_jour ?? e.max_par_jour ?? RENOUV_DEFAUT.max_par_jour,
    // 0 (« sans plafond ») stocké avant la règle M3 : remplacé par le défaut, jamais illimité.
    plafond_tokens_equipe: e.plafond_tokens_equipe || RENOUV_DEFAUT.plafond_tokens_equipe,
    attente_min: s.attente_min ?? e.attente_min ?? RENOUV_DEFAUT.attente_min,
    delai_min: s.delai_min ?? e.delai_min ?? RENOUV_DEFAUT.delai_min,
    objectifs: [...(e.objectifs ?? []), ...(s.objectifs ?? [])],
  };
}

export interface SessionRenouv {
  nom: string; etat: string; vivante: boolean; occupe: boolean;
  /** Dans sa plage de nuit. */
  nuit: boolean;
  /** Un message qui la nomme attend en file (seul réveil permis la nuit). */
  message_nomme: boolean;
  /** Contexte au-delà du seuil de rotation du rôle. */
  contexte_sature: boolean;
  /** Début de l'état courant (ms) : dernier événement de la session. */
  depuis: number;
  taches_ouvertes: number[];
  /** Heures (ms) des renouvellements automatiques des 24 dernières heures. */
  renouvellements: number[];
  /** Parmi eux, ceux déclenchés par un arrêt en erreur (ralentissement sur erreur répétée). */
  renouvellements_erreur?: number;
  politique: PolitiqueRenouvellement;
}
export interface ContexteRenouv { maintenant: number; manuel: boolean; quota_pct: number; tokens_equipe: number }
export type Declencheur = 'budget' | 'erreur' | 'contexte';
export type DecisionRenouv =
  | { renouveler: true; declencheur: Declencheur; motif: string; note: string }
  | { renouveler: false; raison: string; /** Déclencheur présent mais un garde-fou retient : utile au journal à blanc. */ retenu?: boolean };

const LIB_DECL: Record<Declencheur, string> = { budget: 'budget atteint', erreur: 'arrêt en erreur', contexte: 'contexte saturé' };

/**
 * Tâches qui comptent pour le renouvellement automatique : ouvertes et assignées, SAUF celles que la session s'est
 * assignées elle-même (une session ne peut pas se maintenir en vie en se créant du travail). Pur.
 */
export function tachesPourRenouvellement(taches: Array<{ id: number; assigne: string | null; createur: string }>): Map<string, number[]> {
  const m = new Map<string, number[]>();
  for (const t of taches) {
    if (!t.assigne || t.createur === t.assigne) continue;
    m.set(t.assigne, [...(m.get(t.assigne) ?? []), t.id]);
  }
  return m;
}

/** Attente progressive avant le (n+1)-ième renouvellement des 24 h : 0, puis base, 2×base, 4×base… (minutes). */
export function attenteProgressive(dejaFaits: number, baseMin: number): number {
  return dejaFaits <= 0 ? 0 : baseMin * 2 ** Math.min(dejaFaits - 1, 10);
}

/**
 * Décision (pure) de renouveler une session. Déclencheurs : état `budget` ou `erreur` (posés par le système ; `pause`,
 * `arretee` sont des gestes humains ou des freins, `limite_usage` ne se règle pas en renouvelant), ou contexte saturé
 * d'une session vivante au repos. ET objectifs non atteints (tâche ouverte assignée, ou objectif non coché).
 * Garde-fous : jamais en mode manuel ni au-delà de 90 % de quota, jamais la nuit sauf message nommé, plafond de tokens
 * de l'équipe, au plus N par jour, délai de grâce, attente progressive entre deux renouvellements.
 */
export function deciderRenouvellement(s: SessionRenouv, ctx: ContexteRenouv): DecisionRenouv {
  const p = s.politique;
  if (!p.actif) return { renouveler: false, raison: 'politique inactive' };
  const declencheur: Declencheur | null = !s.vivante && s.etat === 'budget' ? 'budget'
    : !s.vivante && s.etat === 'erreur' ? 'erreur'
      : s.vivante && !s.occupe && s.contexte_sature ? 'contexte' : null;
  if (!declencheur) return { renouveler: false, raison: `aucun déclencheur (${s.etat}${s.vivante ? s.occupe ? ', au travail' : ', au repos' : ''})` };
  const ouverts = p.objectifs.filter((o) => !o.fait);
  if (!s.taches_ouvertes.length && !ouverts.length) return { renouveler: false, raison: 'objectifs atteints (aucune tâche ouverte, objectifs cochés)', retenu: true };
  const non = (raison: string): DecisionRenouv => ({ renouveler: false, raison, retenu: true });
  if (ctx.manuel) return non('mode manuel (quota)');
  if (ctx.quota_pct >= 90) return non(`quota à ${Math.round(ctx.quota_pct)} %`);
  if (s.nuit && !s.message_nomme) return non('nuit (seul un message nommé réveille)');
  if (p.plafond_tokens_equipe > 0 && ctx.tokens_equipe >= p.plafond_tokens_equipe) return non(`plafond de l'équipe atteint (${ctx.tokens_equipe} / ${p.plafond_tokens_equipe} tokens sur 24 h)`);
  const faits = s.renouvellements.filter((t) => ctx.maintenant - t < 24 * 60 * MIN).sort((a, b) => a - b);
  if (faits.length >= p.max_par_jour) return non(`déjà ${faits.length} renouvellement(s) sur 24 h (max ${p.max_par_jour})`);
  if (ctx.maintenant - s.depuis < p.delai_min * MIN) return non(`délai de grâce (${p.delai_min} min)`);
  const attente = attenteProgressive(faits.length, p.attente_min);
  const dernier = faits[faits.length - 1];
  if (dernier !== undefined && ctx.maintenant - dernier < attente * MIN) return non(`attente progressive (${attente} min depuis le précédent)`);
  // Erreur répétée de la même session : on ralentit (30, 60 min…) puis on s'arrête à 3 et on laisse l'humain décider.
  const erreurs = s.renouvellements_erreur ?? 0;
  if (declencheur === 'erreur' && erreurs >= 3) return non(`erreurs répétées (${erreurs} renouvellements sur erreur en 24 h) : à toi de voir`);
  if (declencheur === 'erreur' && erreurs >= 1 && dernier !== undefined) {
    const lent = Math.max(attente, 30 * 2 ** (erreurs - 1));
    if (ctx.maintenant - dernier < lent * MIN) return non(`erreur répétée : attente de ${lent} min depuis le précédent`);
  }
  const raisons = [
    s.taches_ouvertes.length ? `${s.taches_ouvertes.slice(0, 6).map((t) => `T${t}`).join(', ')}${s.taches_ouvertes.length > 6 ? '…' : ''} ouverte(s)` : '',
    ouverts.length ? `${ouverts.length} objectif(s) non coché(s)` : '',
  ].filter(Boolean).join(', ');
  const n = faits.length + 1;
  return {
    renouveler: true, declencheur,
    motif: `${LIB_DECL[declencheur]}, ${raisons} (${n}/${p.max_par_jour} sur 24 h)`,
    // Ligne de reprise courte, ajoutée à la mission de la session neuve.
    note: `Renouvellement automatique (${LIB_DECL[declencheur]}) : ${[
      s.taches_ouvertes.length ? `tâches ouvertes ${s.taches_ouvertes.slice(0, 10).map((t) => `T${t}`).join(', ')}` : '',
      ouverts.length ? `objectifs restants : ${ouverts.slice(0, 5).map((o) => o.texte.slice(0, 80)).join(' ; ')}` : '',
    ].filter(Boolean).join(' ; ')}.`,
  };
}
