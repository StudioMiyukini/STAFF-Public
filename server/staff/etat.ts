/*
 * @id     staff.etat
 * @do     ecrire_fichier_etat
 * @role   observabilite
 * @layer  service
 * @human  Staff : fichier d'état en direct par équipe (/opt/staff/espace/etat/<équipe>.md + .json) — sessions, tâches, tokens, interventions humaines ; réécrit toutes les 10 min.
 */
import fs from 'node:fs';
import path from 'node:path';
import { sqlRaw } from '../db/client';
import { ligneQuota } from './quota';
import { lienApercu } from './apercu';
import { cheminsReseau } from './pieces';

export const DOSSIER_ETAT = process.env.STAFF_ETAT_DIR || '/opt/staff/espace/etat';
const PERIODE_MS = 10 * 60 * 1000;

export interface EtatEquipe {
  equipe: string;
  genere_le: string;
  sessions: Array<{ nom: string; role: string | null; cli: string; modele: string | null; etat: string; tache: string | null; tokens_eq: number; tokens_total?: number; periode_debut?: string; budget: number; contexte: number; tokens_jour: number; dernier_texte: string | null; maj_le: string }>;
  taches: Array<{ id: string; titre: string; etat: string; assigne: string | null; tokens_eq: number }>;
  /** Quota des abonnements (une ligne par fournisseur), et mode manuel éventuel. */
  quota?: string[];
  /** Derniers fichiers montrés par l'équipe : lien d'aperçu (Tailscale) d'abord. */
  pieces?: Array<{ nom: string; session: string; legende: string; lien: string | null; chemin: string | null; quand: string }>;
  /** Interventions du veilleur aujourd'hui (relance, relivrer, digest, humain, battement, renouvellement). */
  veilleur?: { total: number; par_action: Record<string, number> };
  totaux: { tokens_eq: number; tokens_total?: number; tokens_jour: number; messages_jour: number; permissions_demandees_jour: number; permissions_en_attente: number; refus_auto_jour: number; questions_humain_jour: number };
}

const fmt = (n: number) => Intl.NumberFormat('fr-FR').format(Math.round(Number(n) || 0));

/** Rendu Markdown compact (lu par le CM : une ligne par session, sans décor). Pur, testé. */
export function rendreEtat(e: EtatEquipe): string {
  const l: string[] = [];
  l.push(`# État de l'équipe ${e.equipe} — ${new Date(e.genere_le).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })}`);
  l.push('');
  l.push(`Fichier réécrit par Staff toutes les 10 min. Données réelles, à citer telles quelles (pas d'arrondi inventé).`);
  l.push('');
  if (e.quota?.length) {
    l.push('## Quota des abonnements');
    for (const q of e.quota) l.push(`- ${q}`);
    l.push('- À 75 % : alerte. À 90 % : toutes les sessions du fournisseur en pause, MODE MANUEL (plus de full auto ni de réveil automatique) jusqu’à décision de l’opérateur.');
    l.push('');
  }
  l.push('## Sessions');
  if (!e.sessions.length) l.push('_aucune_');
  for (const s of e.sessions) {
    const budget = s.budget ? ` / ${fmt(s.budget)} (${Math.round((s.tokens_eq / s.budget) * 100)} %)` : '';
    const depuis = s.periode_debut ? ` depuis le ${new Date(s.periode_debut).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })}` : '';
    const total = s.tokens_total !== undefined && s.tokens_total !== s.tokens_eq ? ` · total ${fmt(s.tokens_total)}` : '';
    l.push(`- **${s.nom}** (${s.role ?? 'profil libre'}, ${s.cli}${s.modele ? ' ' + s.modele : ''}) : ${s.etat}${s.tache ? ', tâche ' + s.tache : ''} · tokens ${fmt(s.tokens_eq)}${budget}${depuis}${total} · aujourd'hui ${fmt(s.tokens_jour)} · contexte ${fmt(s.contexte)}`);
    if (s.dernier_texte) l.push(`  - dernier mot : « ${s.dernier_texte.replace(/\s+/g, ' ').slice(0, 200)} »`);
  }
  l.push('');
  if (e.pieces?.length) {
    l.push('## Derniers fichiers montrés');
    for (const p of e.pieces) l.push(`- ${p.lien ?? p.chemin ?? p.nom} — ${p.legende || p.nom} (${p.session}, ${new Date(p.quand).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', dateStyle: 'short', timeStyle: 'short' })})${p.lien && p.chemin ? ` · ${p.chemin}` : ''}`);
    l.push('');
  }
  l.push('## Tâches');
  if (!e.taches.length) l.push('_aucune tâche enregistrée_');
  for (const t of e.taches) l.push(`- ${t.id} [${t.etat}] ${t.titre}${t.assigne ? ' → ' + t.assigne : ''} · ${fmt(t.tokens_eq)} tokens`);
  l.push('');
  l.push('## Totaux');
  const x = e.totaux;
  l.push(`- Tokens équivalents : ${fmt(x.tokens_eq)} depuis le début de l'expérience (remise à zéro des budgets)${x.tokens_total !== undefined ? `, ${fmt(x.tokens_total)} au total (préparation comprise)` : ''}, ${fmt(x.tokens_jour)} aujourd'hui`);
  l.push(`- Messages entre agents aujourd'hui : ${x.messages_jour}`);
  l.push(`- Interventions humaines aujourd'hui : ${x.permissions_demandees_jour} autorisations demandées (${x.permissions_en_attente} en attente), ${x.questions_humain_jour} questions à l'humain`);
  l.push(`- Actions refusées d'office par les garde-fous aujourd'hui : ${x.refus_auto_jour}`);
  if (e.veilleur) {
    const p = e.veilleur.par_action;
    l.push(`- Interventions du veilleur aujourd'hui : ${e.veilleur.total}${e.veilleur.total ? ` (relances ${p.relance ?? 0}, nouvelles livraisons ${p.relivrer ?? 0}, digests au chef ${p.digest ?? 0}, alertes humaines ${p.humain ?? 0}, battements ${p.battement ?? 0}, renouvellements automatiques ${p.renouvellement ?? 0})` : ''}`);
  }
  l.push('');
  l.push('_Tokens équivalents = entrée + sortie + écriture du cache + 10 % de la lecture du cache._');
  return l.join('\n') + '\n';
}

export async function collecterEtat(equipe: string): Promise<EtatEquipe> {
  const jour = `date_trunc('day', now() AT TIME ZONE 'Europe/Paris') AT TIME ZONE 'Europe/Paris'`;
  const sessions = (await sqlRaw(`
    SELECT s.nom, s.profil_id AS role, s.cli, s.profil_json->>'modele' AS modele, s.etat, s.tache_courante AS tache, s.tokens_eq, s.budget_tokens AS budget,
      s.contexte_tokens AS contexte, s.maj_le, s.periode_debut,
      coalesce((SELECT sum(u.tokens_eq) FROM staff_usage u WHERE u.session_id = s.id), 0)::bigint AS tokens_total,
      coalesce((SELECT sum(u.tokens_eq) FROM staff_usage u WHERE u.session_id = s.id AND u.ts >= ${jour}), 0) AS tokens_jour,
      (SELECT e.donnees->>'texte' FROM staff_evenements e WHERE e.session_id = s.id AND e.type = 'texte' ORDER BY e.id DESC LIMIT 1) AS dernier_texte
    FROM staff_sessions s WHERE NOT s.archivee AND (s.equipe = $1 OR s.projet = $1) ORDER BY s.id`, [equipe])).rows;
  const noms = sessions.map((s: any) => s.nom);
  const ids = (await sqlRaw('SELECT id FROM staff_sessions WHERE nom = ANY($1::text[])', [noms])).rows.map((r: any) => r.id);
  const taches = (await sqlRaw(`SELECT 'T' || id AS id, titre, etat, assigne, tokens_eq FROM staff_taches WHERE projet = $1 OR assigne = ANY($2::text[]) OR createur = ANY($2::text[]) ORDER BY id`, [equipe, noms])).rows;
  const n = async (q: string, p: unknown[]) => Number((await sqlRaw(q, p)).rows[0]?.n ?? 0);
  const totaux = {
    tokens_eq: sessions.reduce((a: number, s: any) => a + Number(s.tokens_eq), 0),
    tokens_total: sessions.reduce((a: number, s: any) => a + Number(s.tokens_total), 0),
    tokens_jour: sessions.reduce((a: number, s: any) => a + Number(s.tokens_jour), 0),
    messages_jour: await n(`SELECT count(*) n FROM staff_messages WHERE de = ANY($1::text[]) AND a <> 'humain' AND cree_le >= ${jour}`, [noms]),
    permissions_demandees_jour: await n(`SELECT count(*) n FROM staff_permissions WHERE session_id = ANY($1::int[]) AND cree_le >= ${jour}`, [ids]),
    permissions_en_attente: await n(`SELECT count(*) n FROM staff_permissions WHERE session_id = ANY($1::int[]) AND etat = 'attente'`, [ids]),
    refus_auto_jour: await n(`SELECT count(*) n FROM staff_evenements WHERE session_id = ANY($1::int[]) AND type = 'refus' AND ts >= ${jour}`, [ids]),
    questions_humain_jour: await n(`SELECT count(*) n FROM staff_messages WHERE de = ANY($1::text[]) AND a = 'humain' AND cree_le >= ${jour}`, [noms]),
  };
  const pieces = (await sqlRaw(`SELECT p.nom, p.source, p.legende, p.cree_le, s.nom AS session FROM staff_pieces p JOIN staff_sessions s ON s.id = p.session_id
    WHERE s.id = ANY($1::int[]) ORDER BY p.id DESC LIMIT 10`, [ids])).rows.map((p: any) => ({
    nom: p.nom, session: p.session, legende: p.legende, quand: p.cree_le, lien: lienApercu(String(p.source)), chemin: cheminsReseau(String(p.source))?.windows ?? null,
  }));
  const veille = (await sqlRaw(`SELECT action, count(*)::int n FROM staff_veille WHERE equipe = $1 AND action <> 'battement_base' AND cree_le >= ${jour} GROUP BY action`, [equipe])).rows;
  const veilleur = { total: veille.reduce((a: number, r: any) => a + r.n, 0), par_action: Object.fromEntries(veille.map((r: any) => [r.action, r.n])) };
  return { equipe, genere_le: new Date().toISOString(), pieces, veilleur, quota: [ligneQuota('claude'), ligneQuota('codex')], sessions, taches, totaux };
}

/** Écrit l'état de chaque équipe (écriture atomique : fichier temporaire puis renommage). */
export async function ecrireEtats(): Promise<string[]> {
  const equipes = (await sqlRaw(`SELECT DISTINCT coalesce(equipe, projet) AS e FROM staff_sessions WHERE NOT archivee AND coalesce(equipe, projet) IS NOT NULL`)).rows.map((r: any) => String(r.e));
  fs.mkdirSync(DOSSIER_ETAT, { recursive: true });
  const ecrits: string[] = [];
  for (const eq of equipes) {
    if (!/^[\w.-]{1,60}$/.test(eq)) continue;
    const e = await collecterEtat(eq);
    for (const [ext, contenu] of [['md', rendreEtat(e)], ['json', JSON.stringify(e, null, 1)]] as const) {
      const f = path.join(DOSSIER_ETAT, `${eq}.${ext}`);
      fs.writeFileSync(f + '.tmp', contenu);
      fs.renameSync(f + '.tmp', f);
      ecrits.push(f);
    }
  }
  return ecrits;
}

export function demarrerEcritureEtat(): void {
  const tour = () => ecrireEtats().catch((e) => console.error('[staff] fichier d’état :', e.message));
  setTimeout(tour, 15_000).unref();
  setInterval(tour, PERIODE_MS).unref();
}
