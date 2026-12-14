/*
 * @id     staff.veille
 * @do     passer_le_veilleur_sur_les_equipes
 * @role   supervision
 * @layer  service
 * @human  Staff : passage périodique du veilleur (60 s) — photographie chaque équipe active depuis la base et le relais, applique les actions graduées (relance, digest au chef, notification), le battement, le renouvellement automatique (niveau 4, politique auto_renouvellement), et journalise tout dans staff_veille. Aucun LLM ; il ne réveille jamais une session arrêtée, il peut seulement la remplacer par une neuve si la politique l'autorise. Guet d'équipe (tout est fait / figée), sitrep périodique (veille.sitrep_min) au superviseur et à principal, mode nuit d'équipe (veille.nuit).
 */
import { sqlRaw } from '../db/client';
import { masquerSecrets } from './auth';
import { getSessionParNom, listeSessions, type SessionRow } from './db';
import { diffuser, dort, estOccupee, estVivante, heureParis, interrompre, journaliser, messageVeilleur, notifier, relivrer, renouvelerAutomatiquement, seuilContexte } from './hub';
import { estManuel, ligneQuota, pourcentMax, type Fournisseur } from './quota';
import { etatBudget } from './budget';
import {
  deciderRenouvellement, normaliserRenouvellement, politiqueRenouvellement, tachesPourRenouvellement, TACHE_OUVERTE,
  type PolitiquePartielle, type SessionRenouv,
  detecter, normaliserVeille, planifier, reglagesVeille, signatureEquipe, texteBattement, texteDigest,
  appliquerNuit, guetEquipe, notificationPermise, nuitActive, texteSitrep,
  type Action, type Fait, type Joignable, type ReglagesPartiels, type ReglagesVeille, type SessionVue, type Signature, type TacheVue,
} from './veilleur';

const PERIODE_MS = Math.max(15, Number(process.env.STAFF_VEILLEUR_PERIODE_S) || 60) * 1000;
/** Destinataire du sitrep en plus du superviseur (session d'orchestration hors Staff : notification ; session Staff de ce nom : message aussi). */
const SITREP_DEST = process.env.STAFF_SITREP_DEST || 'principal';
const ms = (v: unknown) => (v ? new Date(v as string).getTime() : 0);

export interface EquipeConfig { nom: string; superviseur: string | null; veille: ReglagesPartiels | null; auto_renouvellement: PolitiquePartielle | null }
export async function configEquipe(nom: string): Promise<EquipeConfig> {
  const r = (await sqlRaw('SELECT nom, superviseur, veille, auto_renouvellement FROM staff_equipes WHERE nom = $1', [nom])).rows[0];
  return { nom, superviseur: r?.superviseur ?? null, veille: r?.veille ?? null, auto_renouvellement: r?.auto_renouvellement ?? null };
}
/** Politique de renouvellement de l'équipe (studio.json, API) ; null efface (politique inactive). */
export async function definirRenouvellementEquipe(nom: string, politique: unknown): Promise<EquipeConfig> {
  const p = normaliserRenouvellement(politique);
  await sqlRaw(`INSERT INTO staff_equipes (nom, auto_renouvellement) VALUES ($1, $2)
    ON CONFLICT (nom) DO UPDATE SET auto_renouvellement = $2, maj_le = now()`, [nom, p ? JSON.stringify(p) : null]);
  return configEquipe(nom);
}
/** Coche (ou décoche) un objectif de l'équipe. */
export async function cocherObjectif(nom: string, oid: string, fait: boolean): Promise<EquipeConfig> {
  const cfg = await configEquipe(nom);
  const objectifs = cfg.auto_renouvellement?.objectifs ?? [];
  if (!objectifs.some((o) => o.id === oid)) throw new Error(`objectif « ${oid} » inconnu dans ${nom}`);
  return definirRenouvellementEquipe(nom, { ...cfg.auto_renouvellement, objectifs: objectifs.map((o) => (o.id === oid ? { ...o, fait } : o)) });
}
/** Réglages d'équipe (studio.json, API). `veille: null` efface ; `superviseur: null` revient au chef de projet. */
export async function definirEquipe(nom: string, champs: { superviseur?: string | null; veille?: unknown }): Promise<EquipeConfig> {
  const avant = await configEquipe(nom);
  const veille = champs.veille === undefined ? avant.veille : normaliserVeille(champs.veille);
  const superviseur = champs.superviseur === undefined ? avant.superviseur : champs.superviseur;
  await sqlRaw(`INSERT INTO staff_equipes (nom, superviseur, veille) VALUES ($1, $2, $3)
    ON CONFLICT (nom) DO UPDATE SET superviseur = $2, veille = $3, maj_le = now()`, [nom, superviseur, veille ? JSON.stringify(veille) : null]);
  return { ...avant, superviseur, veille };
}

/** Chef de l'équipe : le superviseur déclaré s'il en est membre, sinon la session de rôle chef-projet. */
export function chefDe(membres: Array<Pick<SessionRow, 'nom' | 'profil_id' | 'id'>>, superviseur: string | null): string | null {
  if (superviseur && membres.some((m) => m.nom === superviseur)) return superviseur;
  return [...membres].sort((a, b) => a.id - b.id).find((m) => m.profil_id === 'chef-projet')?.nom ?? null;
}

/** Une session est « au calme » pour le veilleur : nuit, mode manuel, quota ≥ 90 %. */
function auCalme(s: SessionRow): boolean {
  return dort(s) || estManuel(s.cli) || pourcentMax(s.cli as Fournisseur) >= 90;
}

async function enregistrer(equipe: string, a: Action | null, champs: { cle: string; niveau: number; action: string; cible: string | null; texte: string; session?: string | null; tache?: number | null; signature?: Signature }): Promise<boolean> {
  const r = await sqlRaw(`INSERT INTO staff_veille (equipe, session_nom, tache, cle, niveau, action, cible, texte, signature) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)
    ON CONFLICT (cle, niveau) DO NOTHING RETURNING id`,
    [equipe, champs.session ?? a?.anomalie.session ?? null, champs.tache ?? a?.anomalie.tache ?? null, champs.cle, champs.niveau, champs.action, champs.cible, masquerSecrets(champs.texte).slice(0, 2000), champs.signature ? JSON.stringify(champs.signature) : null]);
  return (r.rowCount ?? 0) > 0;
}

/** Trace sobre dans l'interface : notification déjà « traitée » (visible dans « toutes », sans compteur ni push). */
async function traceSobre(titre: string, corps: string, sessionId: number | null): Promise<void> {
  const r = await sqlRaw(`INSERT INTO staff_notifications (type, titre, corps, session_id, lue) VALUES ('veilleur', $1, $2, $3, true) RETURNING *`, [masquerSecrets(titre).slice(0, 200), masquerSecrets(corps).slice(0, 2000), sessionId]);
  diffuser('notification', r.rows[0]);
}

export interface BilanPassage { equipes: number; anomalies: number; actions: number; renouvellements: number; simulation?: Array<{ equipe: string; chef: string | null; anomalies: string[]; actions: string[]; renouvellement?: string[] }> }

/**
 * Un passage sur toutes les équipes. `maintenant` injectable pour les essais.
 * `simulation` : à blanc (rien n'est envoyé ni journalisé), sur une équipe donnée, même à l'arrêt ou sans chef (veille forcée).
 */
export async function passageVeille(maintenant = Date.now(), opts: { simulation?: boolean; equipe?: string } = {}): Promise<BilanPassage> {
  const bilan: BilanPassage = { equipes: 0, anomalies: 0, actions: 0, renouvellements: 0, ...(opts.simulation ? { simulation: [] } : {}) };
  if (process.env.STAFF_VEILLEUR === '0' && !opts.simulation) return bilan;
  const toutes = await listeSessions();
  const equipes = [...new Set(toutes.map((s) => s.equipe).filter((e): e is string => !!e))].filter((e) => !opts.equipe || e === opts.equipe);
  for (const equipe of equipes) {
    try {
      const membres = toutes.filter((s) => s.equipe === equipe);
      const cfg = await configEquipe(equipe);
      // Renouvellement automatique : politique active pour au moins une session (équipe ou session).
      const politiques = new Map(membres.map((m) => [m.nom, politiqueRenouvellement(cfg.auto_renouvellement, normaliserRenouvellement(m.auto_renouvellement ?? null))]));
      const renouv = [...politiques.values()].some((p) => p.actif);
      // Équipe à l'arrêt (aucune session vivante : pause générale, mode manuel, hors expérience) : seul le renouvellement
      // peut encore agir (sessions arrêtées par le système avec des objectifs ouverts) ; sinon on n'y touche pas.
      const vivante = membres.some((m) => estVivante(m.id));
      if (!opts.simulation && !vivante && !renouv) continue;
      const chef = chefDe(membres, cfg.superviseur);
      const aUnChef = !!chef || !!opts.simulation;
      // Mode nuit de l'équipe (ST-6) : délais multipliés pendant la plage `veille.nuit`.
      const nuitE = reglagesVeille(cfg.veille, null, aUnChef).nuit ?? null;
      const nuit = nuitActive(nuitE, heureParis(new Date(maintenant)).hm);
      const avecNuit = (r: ReglagesVeille) => (nuit && nuitE ? appliquerNuit(r, nuitE.facteur) : r);
      const regl = new Map<string, ReglagesVeille>(membres.map((m) => [m.nom, avecNuit(reglagesVeille(cfg.veille, normaliserVeille(m.veille ?? null), aUnChef))]));
      const reglEquipe = avecNuit(reglagesVeille(cfg.veille, null, aUnChef));
      const veilleActive = [...regl.values()].some((r) => r.actif) || reglEquipe.actif;
      if (!veilleActive && !renouv && !opts.simulation) continue;
      bilan.equipes++;
      const sim = opts.simulation ? bilan.simulation : undefined;
      if (veilleActive && (vivante || opts.simulation)) {
        const r = await passageEquipe(equipe, membres, chef, regl, reglEquipe, maintenant, sim, nuit);
        bilan.anomalies += r.anomalies; bilan.actions += r.actions;
      }
      if (renouv || opts.simulation) bilan.renouvellements += await passageRenouvellement(equipe, membres, politiques, maintenant, sim);
    } catch (e: any) { console.error('[staff] veilleur', equipe, ':', e.message); if (opts.simulation) throw e; }
  }
  return bilan;
}

async function passageEquipe(equipe: string, membres: SessionRow[], chef: string | null, regl: Map<string, ReglagesVeille>, reglEquipe: ReglagesVeille, maintenant: number,
  simulation?: NonNullable<BilanPassage['simulation']>, nuit = false) {
  const noms = membres.map((m) => m.nom), ids = membres.map((m) => m.id);
  const parNom = new Map(membres.map((m) => [m.nom, m]));
  const taches: TacheVue[] = (await sqlRaw(`SELECT id, titre, etat, assigne, createur, attend, bloquee_le, maj_le FROM staff_taches
    WHERE (assigne = ANY($1::text[]) OR createur = ANY($1::text[]) OR id IN (SELECT attend FROM staff_taches WHERE assigne = ANY($1::text[]) AND attend IS NOT NULL))
      AND (etat <> 'faite' OR maj_le > now() - interval '2 days') ORDER BY id`, [noms])).rows
    .map((t: any) => ({ id: t.id, titre: t.titre, etat: t.etat, assigne: t.assigne, createur: t.createur, attend: t.attend, bloquee_le: t.bloquee_le ? ms(t.bloquee_le) : null, maj_le: ms(t.maj_le) }));
  const activite = new Map<number, number>((await sqlRaw(`SELECT DISTINCT ON (session_id) session_id, ts FROM staff_evenements
    WHERE session_id = ANY($1::int[]) AND type <> 'veilleur' ORDER BY session_id, id DESC`, [ids])).rows.map((r: any) => [r.session_id, ms(r.ts)]));
  const files = new Map<string, any>((await sqlRaw(`SELECT d.session_nom, count(*)::int n, min(m.id) id, min(m.cree_le) depuis FROM staff_destinataires d
    JOIN staff_messages m ON m.id = d.message_id WHERE d.session_nom = ANY($1::text[]) AND d.etat = 'emis' AND m.prio <> 'basse' AND m.de <> 'humain'
    GROUP BY d.session_nom`, [noms])).rows.map((r: any) => [r.session_nom, r]));
  const vues: SessionVue[] = membres.map((m) => {
    const f = files.get(m.nom);
    return {
      nom: m.nom, etat: m.etat, vivante: estVivante(m.id), occupe: estOccupee(m.id),
      dort: auCalme(m), manuel: estManuel(m.cli), budget_depasse: etatBudget(Number(m.tokens_eq), Number(m.budget_tokens)) === 'depasse',
      activite: activite.get(m.id) ?? ms(m.maj_le), en_file: f?.n ?? 0, plus_vieux_en_file: f ? { id: f.id, depuis: ms(f.depuis) } : null,
      reglages: regl.get(m.nom)!, arret_origine: m.arret_origine,
    };
  });
  const vueParNom = new Map(vues.map((v) => [v.nom, v]));
  const joignable = (nom: string): Joignable => {
    const v = vueParNom.get(nom);
    if (!v) return 'jamais';
    if (v.dort) return 'plus_tard';
    if (v.budget_depasse || !v.vivante) return 'jamais';
    return 'oui';
  };
  const faits = new Map<string, Fait>((await sqlRaw(`SELECT cle, max(niveau)::int niveau, max(cree_le) ts, min(cree_le) FILTER (WHERE niveau = 1) ts1 FROM staff_veille
    WHERE equipe = $1 AND niveau > 0 AND cree_le > now() - interval '14 days' GROUP BY cle`, [equipe])).rows.map((r: any) => [r.cle, { niveau: r.niveau, ts: ms(r.ts), ts1: r.ts1 ? ms(r.ts1) : null }]));
  const anomalies = detecter(vues, taches, maintenant);
  const actions = planifier(anomalies, faits, {
    maintenant, chef, joignable, reglages: (n) => regl.get(n) ?? reglagesVeille(null, null, false), activite: (n) => vueParNom.get(n)?.activite ?? 0,
  });
  const guet = guetEquipe(equipe, vues, taches, maintenant, reglEquipe);
  if (simulation) {
    const pieces = Number((await sqlRaw('SELECT count(*)::int n FROM staff_pieces WHERE session_id = ANY($1::int[])', [ids])).rows[0]?.n ?? 0);
    simulation.push({ equipe, chef, anomalies: [...anomalies.map((a) => `${a.type} ${a.cle} : ${a.ligne}`), `signature : ${Object.keys(signatureEquipe(taches, pieces).taches).length} tâche(s), ${pieces} pièce(s)`,
      ...(guet ? [`${guet.type} ${guet.cle} : ${guet.ligne}`] : []), ...(nuit ? [`mode nuit : délais ×${reglEquipe.nuit?.facteur}, notifications ${reglEquipe.nuit?.push}`] : [])],
      actions: [...actions.map((a) => `${a.niveau} ${a.type} → ${a.cible ?? 'humain'} : ${a.texte || a.anomalie.ligne}`),
        ...(reglEquipe.sitrep_min ? [`sitrep toutes les ${reglEquipe.sitrep_min} min → ${chef ?? '(pas de chef)'} + ${SITREP_DEST}`] : [])] });
    return { anomalies: anomalies.length, actions: 0 };
  }
  let faites = 0;
  const digest: Action[] = [], humain: Action[] = [];
  for (const a of actions) {
    if (a.type === 'digest') { digest.push(a); continue; }
    if (a.type === 'humain') { humain.push(a); continue; }
    const cible = a.cible ? parNom.get(a.cible) : undefined;
    if (!cible) continue;
    if (!(await enregistrer(equipe, a, { cle: a.cle, niveau: a.niveau, action: a.type, cible: a.cible, texte: a.texte || a.anomalie.ligne }))) continue;
    faites++;
    const concerne = parNom.get(a.anomalie.session) ?? cible;
    if (a.type === 'interrompre') {
      // Tour figé, relance sans effet : on interrompt le tour (la session reste vivante et reprend au message suivant).
      await interrompre(cible.id);
      await journaliser(cible.id, 'veilleur', { texte: `veilleur : ${a.texte}` });
    } else if (a.type === 'relivrer') {
      await relivrer(cible.id);
      await journaliser(cible.id, 'veilleur', { texte: `veilleur : nouvel essai de livraison (${a.anomalie.ligne})` });
    } else {
      await messageVeilleur(cible, a.texte, a.anomalie.tache ?? null);
      // Dépendance levée : la tâche qui attendait repasse « en cours » (le veilleur la suivra comme une tâche ouverte).
      if (a.anomalie.type === 'dependance' && a.anomalie.tache) await sqlRaw(`UPDATE staff_taches SET etat = 'en_cours', maj_le = now() WHERE id = $1 AND etat = 'bloquee'`, [a.anomalie.tache]);
      await journaliser(cible.id, 'veilleur', { texte: `veilleur → ${cible.nom} : ${a.texte}` });
      if (concerne.id !== cible.id) await journaliser(concerne.id, 'veilleur', { texte: `veilleur → ${cible.nom} (pour ${concerne.nom}) : ${a.texte}` });
    }
    await traceSobre(`Veilleur : ${a.type === 'relivrer' ? 'nouvel essai de livraison' : a.type === 'interrompre' ? 'tour interrompu' : 'relance'} → ${cible.nom}`, a.anomalie.ligne, concerne.id);
  }
  // Digest : un seul message au chef par passage, quelques lignes.
  const sChef = chef ? parNom.get(chef) : undefined;
  if (digest.length && sChef) {
    const retenues: Action[] = [];
    for (const a of digest) if (await enregistrer(equipe, a, { cle: a.cle, niveau: 2, action: 'digest', cible: chef, texte: a.texte })) retenues.push(a);
    if (retenues.length) {
      const texte = texteDigest(equipe, retenues.map((a) => a.texte));
      await messageVeilleur(sChef, texte);
      await journaliser(sChef.id, 'veilleur', { texte: `veilleur → ${sChef.nom} (digest) : ${retenues.map((a) => a.texte).join(' · ')}` });
      await traceSobre(`Veilleur : digest → ${sChef.nom} (${retenues.length})`, retenues.map((a) => a.texte).join('\n'), sChef.id);
      faites += retenues.length;
    }
  }
  // Humain : une notification poussée par équipe et par passage.
  if (humain.length) {
    const retenues: Action[] = [];
    for (const a of humain) if (await enregistrer(equipe, a, { cle: a.cle, niveau: 3, action: 'humain', cible: 'humain', texte: a.texte })) retenues.push(a);
    if (retenues.length) {
      const sid = parNom.get(retenues[0].anomalie.session)?.id ?? sChef?.id ?? null;
      // Mode nuit (ST-6) : seuls les incidents critiques sont poussés ; le reste est tracé sans notification.
      const pousses = retenues.filter((a) => notificationPermise(a.anomalie.type, reglEquipe.nuit, nuit));
      const tus = retenues.filter((a) => !pousses.includes(a));
      if (pousses.length) await notifier('veilleur', `Veilleur ${equipe} : ${pousses.length} blocage(s) persistant(s)`, pousses.map((a) => a.texte).join('\n'), sid);
      if (tus.length) await traceSobre(`Veilleur ${equipe} (nuit, non critique) : ${tus.length} blocage(s)`, tus.map((a) => a.texte).join('\n'), sid);
      for (const a of retenues) { const s = parNom.get(a.anomalie.session); if (s) await journaliser(s.id, 'veilleur', { texte: `veilleur → humain : ${a.texte}` }); }
      // Tour figé : le chef reçoit aussi un digest (il peut réassigner), en plus de la notification.
      const figes = retenues.filter((a) => a.anomalie.type === 'fige' && a.anomalie.session !== chef);
      if (figes.length && sChef && joignable(sChef.nom) === 'oui') {
        await messageVeilleur(sChef, texteDigest(equipe, figes.map((a) => a.texte)));
        await journaliser(sChef.id, 'veilleur', { texte: `veilleur → ${sChef.nom} (digest) : ${figes.map((a) => a.texte).join(' · ')}` });
      }
      faites += retenues.length;
    }
  }
  if (reglEquipe.actif && reglEquipe.battement_min > 0 && sChef) faites += await battement(equipe, sChef, joignable(sChef.nom), ids, taches, reglEquipe.battement_min, maintenant);
  // Guet d'équipe (ST-4) : « tout est fait » / « figée depuis N min », une fois par état (clé), au chef et à l'humain.
  if (reglEquipe.actif && guet && await enregistrer(equipe, null, { cle: guet.cle, niveau: 3, action: guet.type, cible: 'humain', texte: guet.ligne, session: chef, tache: guet.ouvertes[0] ?? null })) {
    faites++;
    if (sChef && joignable(sChef.nom) === 'oui') {
      await messageVeilleur(sChef, guet.relance);
      await journaliser(sChef.id, 'veilleur', { texte: `veilleur → ${sChef.nom} : ${guet.relance}` });
    }
    const titre = guet.type === 'equipe_fait' ? `${equipe} : tout est fait` : `${equipe} : équipe figée`;
    if (notificationPermise(guet.type, reglEquipe.nuit, nuit)) await notifier('veilleur', titre, `${guet.ligne}\n(pour ${SITREP_DEST})`, sChef?.id ?? null);
    else await traceSobre(titre, guet.ligne, sChef?.id ?? null);
  }
  if (reglEquipe.actif && (reglEquipe.sitrep_min ?? 0) > 0) faites += await sitrep(equipe, sChef ?? null, chef ? joignable(chef) : 'jamais', vues, taches, reglEquipe.sitrep_min!, maintenant);
  return { anomalies: anomalies.length, actions: faites };
}

/**
 * Sitrep périodique (ST-4, `veille.sitrep_min`) : au superviseur (message du veilleur, s'il est joignable) et à principal
 * (notification `sitrep`, non poussée : visible dans l'interface et l'API ; message aussi si une session Staff porte ce nom).
 * Une fois par tranche de `minutes` (clé de tranche dédoublonnée en base).
 */
async function sitrep(equipe: string, chef: SessionRow | null, j: Joignable, vues: SessionVue[], taches: TacheVue[], minutes: number, maintenant: number): Promise<number> {
  const tranche = Math.floor(maintenant / (minutes * 60_000));
  const dernier = (await sqlRaw(`SELECT cree_le FROM staff_veille WHERE equipe = $1 AND action = 'sitrep' ORDER BY id DESC LIMIT 1`, [equipe])).rows[0];
  const depuis = dernier ? ms(dernier.cree_le) : maintenant - minutes * 60_000;
  const quota = (['claude', 'codex'] as Fournisseur[]).map((f) => ligneQuota(f)).filter((l) => !/inconnu/.test(l)).join(' · ');
  const texte = texteSitrep(equipe, vues, taches, maintenant, depuis, heureParis(new Date(maintenant)).hm, quota ? `Quota : ${quota}.` : '');
  if (!(await enregistrer(equipe, null, { cle: `sitrep:${equipe}:${tranche}`, niveau: 0, action: 'sitrep', cible: SITREP_DEST, texte, session: chef?.nom ?? null }))) return 0;
  if (chef && j === 'oui') {
    await messageVeilleur(chef, texte);
    await journaliser(chef.id, 'veilleur', { texte: `veilleur → ${chef.nom} (sitrep)` });
  }
  const dest = await getSessionParNom(SITREP_DEST).catch(() => null);
  if (dest && !dest.archivee && dest.nom !== chef?.nom && estVivante(dest.id)) await messageVeilleur(dest, texte);
  await notifier('sitrep', `Sitrep ${equipe} (pour ${SITREP_DEST})`, texte, chef?.id ?? null);
  return 1;
}

/** Battement : digest au chef seulement si l'état de l'équipe a changé depuis le précédent. Le premier passage pose la référence. */
async function battement(equipe: string, chef: SessionRow, j: Joignable, ids: number[], taches: TacheVue[], minutes: number, maintenant: number): Promise<number> {
  const dernier = (await sqlRaw(`SELECT signature, cree_le FROM staff_veille WHERE equipe = $1 AND action IN ('battement', 'battement_base') ORDER BY id DESC LIMIT 1`, [equipe])).rows[0];
  const pieces = Number((await sqlRaw('SELECT count(*)::int n FROM staff_pieces WHERE session_id = ANY($1::int[])', [ids])).rows[0]?.n ?? 0);
  const sig = signatureEquipe(taches, pieces);
  const cle = `battement:${equipe}:${maintenant}`;
  if (!dernier?.signature) { await enregistrer(equipe, null, { cle, niveau: 0, action: 'battement_base', cible: null, texte: 'référence du battement', signature: sig }); return 0; }
  if (maintenant - ms(dernier.cree_le) < minutes * 60_000 || j !== 'oui') return 0;
  const texte = texteBattement(dernier.signature, sig, Object.fromEntries(taches.map((t) => [`T${t.id}`, t.assigne])), minutes);
  if (!texte) return 0;
  await enregistrer(equipe, null, { cle, niveau: 0, action: 'battement', cible: chef.nom, texte, session: chef.nom, signature: sig });
  await messageVeilleur(chef, texte);
  await journaliser(chef.id, 'veilleur', { texte: `veilleur → ${chef.nom} (battement) : ${texte}` });
  return 1;
}

// ───────────────────────── Renouvellement automatique (niveau 4) ─────────────────────────
/** Tâches ouvertes assignées, par nom de session. */
async function tachesOuvertes(noms: string[]): Promise<Map<string, number[]>> {
  const m = new Map<string, number[]>();
  if (!noms.length) return m;
  const r = await sqlRaw(`SELECT id, assigne, createur FROM staff_taches WHERE assigne = ANY($1::text[]) AND etat = ANY($2::text[]) ORDER BY id`, [noms, [...TACHE_OUVERTE]]);
  return tachesPourRenouvellement(r.rows as Array<{ id: number; assigne: string; createur: string }>);
}

/**
 * Niveau 4 du veilleur : remplace par une session neuve (mécanisme `renouveler`, reprise depuis le fichier `suivi`)
 * une session arrêtée par le système (budget, erreur) ou au contexte saturé, tant que ses objectifs ne sont pas atteints.
 * Décision pure dans veilleur.deciderRenouvellement ; ici : photographie, exécution, journal (staff_veille, fil 👁).
 */
async function passageRenouvellement(equipe: string, membres: SessionRow[], politiques: Map<string, ReturnType<typeof politiqueRenouvellement>>, maintenant: number,
  simulation?: NonNullable<BilanPassage['simulation']>): Promise<number> {
  const noms = membres.map((m) => m.nom), ids = membres.map((m) => m.id);
  const taches = await tachesOuvertes(noms);
  const activite = new Map<number, number>((await sqlRaw(`SELECT DISTINCT ON (session_id) session_id, ts FROM staff_evenements
    WHERE session_id = ANY($1::int[]) AND type <> 'veilleur' ORDER BY session_id, id DESC`, [ids])).rows.map((r: any) => [r.session_id, ms(r.ts)]));
  const nommes = new Set<string>((await sqlRaw(`SELECT DISTINCT d.session_nom FROM staff_destinataires d JOIN staff_messages m ON m.id = d.message_id
    WHERE d.session_nom = ANY($1::text[]) AND d.etat = 'emis' AND m.a = d.session_nom`, [noms])).rows.map((r: any) => r.session_nom));
  const faits = new Map<string, number[]>();
  const surErreur = new Map<string, number>();
  for (const r of (await sqlRaw(`SELECT session_nom, cree_le, texte FROM staff_veille WHERE equipe = $1 AND action = 'renouvellement' AND cree_le > now() - interval '24 hours'`, [equipe])).rows as any[]) {
    faits.set(r.session_nom, [...(faits.get(r.session_nom) ?? []), ms(r.cree_le)]);
    if (String(r.texte).startsWith('arrêt en erreur')) surErreur.set(r.session_nom, (surErreur.get(r.session_nom) ?? 0) + 1);
  }
  // Consommation de l'équipe sur 24 h glissantes, sessions archivées (renouvelées) comprises.
  const tokensEquipe = Number((await sqlRaw(`SELECT coalesce(sum(u.tokens_eq), 0)::bigint t FROM staff_usage u JOIN staff_sessions s ON s.id = u.session_id
    WHERE s.equipe = $1 AND u.ts > now() - interval '24 hours'`, [equipe])).rows[0]?.t ?? 0);
  const lignes: string[] = [];
  let n = 0;
  for (const m of membres) {
    const politique = politiques.get(m.nom)!;
    if (!politique.actif && !simulation) continue;
    const vue: SessionRenouv = {
      nom: m.nom, etat: m.etat, vivante: estVivante(m.id), occupe: estOccupee(m.id), nuit: dort(m), message_nomme: nommes.has(m.nom),
      contexte_sature: Number(m.contexte_tokens) >= seuilContexte(m), depuis: activite.get(m.id) ?? ms(m.maj_le),
      taches_ouvertes: taches.get(m.nom) ?? [], renouvellements: faits.get(m.nom) ?? [], renouvellements_erreur: surErreur.get(m.nom) ?? 0, politique,
    };
    const d = deciderRenouvellement(vue, { maintenant, manuel: estManuel(m.cli), quota_pct: pourcentMax(m.cli as Fournisseur), tokens_equipe: tokensEquipe });
    if (simulation) { lignes.push(`${m.nom} : ${d.renouveler ? `RENOUVELER — ${d.motif}` : d.raison}`); continue; }
    if (!d.renouveler) continue;
    // Journal d'abord (compte et attente progressive valent même si la création échoue : pas de boucle).
    if (!(await enregistrer(equipe, null, { cle: `renouv:${m.nom}:${maintenant}`, niveau: 4, action: 'renouvellement', cible: m.nom, texte: d.motif, session: m.nom, tache: vue.taches_ouvertes[0] ?? null }))) continue;
    n++;
    await journaliser(m.id, 'veilleur', { texte: `veilleur : renouvellement automatique (${d.motif})` });
    try {
      const neuve = await renouvelerAutomatiquement(m.id, d.note);
      if (neuve?.id) await journaliser(neuve.id, 'veilleur', { texte: `veilleur : session neuve, renouvellement automatique de ${m.nom} (${d.motif})` });
      await traceSobre(`Veilleur : ${m.nom} renouvelée automatiquement`, d.motif, neuve?.id ?? m.id);
    } catch (e: any) {
      await journaliser(m.id, 'veilleur', { texte: `veilleur : renouvellement impossible : ${e.message}` });
      await notifier('erreur', `${m.nom} : renouvellement automatique impossible`, String(e.message).slice(0, 500), m.id);
    }
  }
  if (simulation) {
    const e = simulation.find((x) => x.equipe === equipe);
    const tete = `tokens de l'équipe sur 24 h : ${tokensEquipe}`;
    if (e) e.renouvellement = [tete, ...lignes]; else simulation.push({ equipe, chef: null, anomalies: [], actions: [], renouvellement: [tete, ...lignes] });
  }
  return n;
}

// ───────────────────────── Arborescence (interface) ─────────────────────────
/**
 * Données de l'arbre des sessions pour l'interface : réglages d'équipe (superviseur, politique de renouvellement),
 * tâches ouvertes par session, renouvellements automatiques sur 24 h, anciennes sessions renouvelées (rattachées à la suivante).
 */
export async function vueArbre() {
  const equipes = (await sqlRaw('SELECT nom, superviseur, auto_renouvellement FROM staff_equipes ORDER BY nom')).rows;
  const taches: Record<string, number[]> = {};
  for (const t of (await sqlRaw(`SELECT id, assigne FROM staff_taches WHERE assigne IS NOT NULL AND etat = ANY($1::text[]) ORDER BY id`, [[...TACHE_OUVERTE]])).rows as any[]) (taches[t.assigne] ??= []).push(t.id);
  const renouvellements: Record<string, number> = Object.fromEntries((await sqlRaw(`SELECT session_nom, count(*)::int n FROM staff_veille
    WHERE action = 'renouvellement' AND cree_le > now() - interval '24 hours' AND session_nom IS NOT NULL GROUP BY session_nom`)).rows.map((r: any) => [r.session_nom, r.n]));
  // Anciennes sessions renouvelées (`<nom>-avant-AAAAMMJJhhmm`), 30 derniers jours, 5 au plus par nom.
  const anciennes = (await sqlRaw(`SELECT id, nom, etat, equipe, maj_le, coalesce((SELECT sum(u.tokens_eq) FROM staff_usage u WHERE u.session_id = s.id), 0)::bigint tokens_total
    FROM (SELECT *, row_number() OVER (PARTITION BY regexp_replace(nom, '-avant-[0-9]{12}$', '') ORDER BY id DESC) rn FROM staff_sessions
      WHERE archivee AND nom ~ '-avant-[0-9]{12}$' AND maj_le > now() - interval '30 days') s WHERE rn <= 5 ORDER BY id DESC`)).rows
    .map((r: any) => ({ ...r, tokens_total: Number(r.tokens_total) }));
  return { equipes, taches, renouvellements, anciennes };
}

/** Journal du veilleur (compte rendu, interface) : interventions par type et dernières lignes. */
export async function journalVeille(equipe?: string, depuis?: string) {
  const cond: string[] = ["action <> 'battement_base'"], p: unknown[] = [];
  if (equipe) { p.push(equipe); cond.push(`equipe = $${p.length}`); }
  if (depuis) { p.push(depuis); cond.push(`cree_le >= $${p.length}::timestamptz`); }
  const where = 'WHERE ' + cond.join(' AND ');
  const compte = (await sqlRaw(`SELECT action, count(*)::int n FROM staff_veille ${where} GROUP BY action`, p)).rows;
  const lignes = (await sqlRaw(`SELECT id, equipe, session_nom, tache, niveau, action, cible, texte, cree_le FROM staff_veille ${where} ORDER BY id DESC LIMIT 200`, p)).rows;
  const parAction = Object.fromEntries(compte.map((c: any) => [c.action, c.n]));
  return { total: compte.reduce((a: number, c: any) => a + c.n, 0), par_action: parAction, journal: lignes };
}

let enCours = false;
export function demarrerVeilleur(): void {
  const tour = async () => {
    if (enCours) return;
    enCours = true;
    try { await passageVeille(); } catch (e: any) { console.error('[staff] veilleur :', e.message); } finally { enCours = false; }
  };
  setTimeout(() => void tour(), 90_000).unref();
  setInterval(() => void tour(), PERIODE_MS).unref();
}
