/*
 * @id     staff.db
 * @do     creer_schema_staff
 * @role   persistance
 * @layer  infra
 * @human  Staff : tables du module (sessions, événements, permissions, messages, accusés, notifications, usage, tâches), DDL idempotent.
 */
import { sqlRaw } from '../db/client';

const DDL = `
CREATE TABLE IF NOT EXISTS staff_sessions (
  id              serial PRIMARY KEY,
  nom             text NOT NULL UNIQUE,
  cli             text NOT NULL DEFAULT 'claude',
  machine         text NOT NULL DEFAULT 'srv',
  dossier         text NOT NULL,
  profil_id       text,
  profil_version  integer,
  profil_json     jsonb NOT NULL DEFAULT '{}'::jsonb,
  mission         text NOT NULL DEFAULT '',
  etat            text NOT NULL DEFAULT 'creee',
  cli_session_id  text,
  sel             text NOT NULL,
  equipe          text,
  projet          text,
  tache_courante  text,
  regles_auto     jsonb NOT NULL DEFAULT '[]'::jsonb,
  budget_tokens   bigint NOT NULL DEFAULT 0,
  tokens_eq       bigint NOT NULL DEFAULT 0,
  cout_usd        double precision NOT NULL DEFAULT 0,
  contexte_tokens integer NOT NULL DEFAULT 0,
  derniere_erreur text,
  archivee        boolean NOT NULL DEFAULT false,
  cree_le         timestamptz NOT NULL DEFAULT now(),
  maj_le          timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS staff_evenements (
  id          bigserial PRIMARY KEY,
  session_id  integer NOT NULL REFERENCES staff_sessions(id) ON DELETE CASCADE,
  ts          timestamptz NOT NULL DEFAULT now(),
  type        text NOT NULL,
  donnees     jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS staff_evenements_session ON staff_evenements(session_id, id);
CREATE TABLE IF NOT EXISTS staff_permissions (
  id          serial PRIMARY KEY,
  session_id  integer NOT NULL REFERENCES staff_sessions(id) ON DELETE CASCADE,
  outil       text NOT NULL,
  entree      jsonb NOT NULL DEFAULT '{}'::jsonb,
  etat        text NOT NULL DEFAULT 'attente',
  raison      text,
  cree_le     timestamptz NOT NULL DEFAULT now(),
  decide_le   timestamptz
);
CREATE INDEX IF NOT EXISTS staff_permissions_attente ON staff_permissions(etat) WHERE etat = 'attente';
CREATE TABLE IF NOT EXISTS staff_messages (
  id          serial PRIMARY KEY,
  de          text NOT NULL,
  a           text NOT NULL,
  objet       text NOT NULL,
  corps       text NOT NULL DEFAULT '',
  prio        text NOT NULL DEFAULT 'normale',
  projet      text,
  tache       text,
  fil         integer,
  repond_a    integer,
  ref         text,
  motif       text,
  resume      text,
  accuse      boolean NOT NULL DEFAULT false,
  cree_le     timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS staff_destinataires (
  message_id  integer NOT NULL REFERENCES staff_messages(id) ON DELETE CASCADE,
  session_nom text NOT NULL,
  etat        text NOT NULL DEFAULT 'emis',
  maj_le      timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (message_id, session_nom)
);
CREATE INDEX IF NOT EXISTS staff_destinataires_boite ON staff_destinataires(session_nom, etat);
CREATE TABLE IF NOT EXISTS staff_notifications (
  id          serial PRIMARY KEY,
  type        text NOT NULL,
  titre       text NOT NULL,
  corps       text NOT NULL DEFAULT '',
  session_id  integer,
  lue         boolean NOT NULL DEFAULT false,
  cree_le     timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS staff_usage (
  id                bigserial PRIMARY KEY,
  session_id        integer NOT NULL REFERENCES staff_sessions(id) ON DELETE CASCADE,
  ts                timestamptz NOT NULL DEFAULT now(),
  input_tokens      integer NOT NULL DEFAULT 0,
  output_tokens     integer NOT NULL DEFAULT 0,
  cache_creation    integer NOT NULL DEFAULT 0,
  cache_read        integer NOT NULL DEFAULT 0,
  tokens_eq         integer NOT NULL DEFAULT 0,
  cout_usd          double precision NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS staff_usage_session ON staff_usage(session_id, ts);
CREATE TABLE IF NOT EXISTS staff_taches (
  id          serial PRIMARY KEY,
  titre       text NOT NULL,
  etat        text NOT NULL DEFAULT 'a_faire',
  assigne     text,
  createur    text NOT NULL,
  projet      text,
  parent      integer,
  resultat    text,
  budget_tokens bigint NOT NULL DEFAULT 0,
  tokens_eq   bigint NOT NULL DEFAULT 0,
  cree_le     timestamptz NOT NULL DEFAULT now(),
  maj_le      timestamptz NOT NULL DEFAULT now()
);
`;

export async function initStaffDb(): Promise<void> {
  await sqlRaw(DDL);
  // Tour en cours au moment d'un arrêt brutal : sert à relancer la session à la reprise.
  await sqlRaw('ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS tour_en_cours boolean NOT NULL DEFAULT false');
  // Période de budget : tokens_eq compte depuis periode_debut (remise à zéro) ; le total vit dans staff_usage.
  await sqlRaw('ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS periode_debut timestamptz NOT NULL DEFAULT now()');
  // Rotation automatique : fichier de passation de la session, et étape en cours (null | passation).
  await sqlRaw('ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS suivi text');
  await sqlRaw('ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS rotation_etat text');
  // Réveils système à heure fixe (HH:MM, heure de Paris), ex. points du CM toutes les 2 h.
  await sqlRaw("ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS reveils jsonb NOT NULL DEFAULT '[]'::jsonb");
  // Remote Control : adresse claude.ai/code de la session (posée par le relais, effacée à l'arrêt).
  await sqlRaw('ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS rc_url text');
  // Mode nuit : { de: "HH:MM", a: "HH:MM" } (heure de Paris) ; la nuit, seul un message adressé nommément réveille la session.
  await sqlRaw('ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS nuit jsonb');
  // Veilleur (supervision déterministe) : réglages par session, par équipe (+ superviseur), dépendances de tâches, journal.
  await sqlRaw('ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS veille jsonb');
  await sqlRaw('ALTER TABLE staff_taches ADD COLUMN IF NOT EXISTS attend integer');
  await sqlRaw('ALTER TABLE staff_taches ADD COLUMN IF NOT EXISTS bloquee_le timestamptz');
  await sqlRaw(`CREATE TABLE IF NOT EXISTS staff_equipes (
    nom text PRIMARY KEY, superviseur text, veille jsonb, maj_le timestamptz NOT NULL DEFAULT now())`);
  await sqlRaw(`CREATE TABLE IF NOT EXISTS staff_veille (
    id bigserial PRIMARY KEY, equipe text NOT NULL, session_nom text, tache integer, cle text NOT NULL, niveau integer NOT NULL,
    action text NOT NULL, cible text, texte text NOT NULL DEFAULT '', signature jsonb, cree_le timestamptz NOT NULL DEFAULT now())`);
  await sqlRaw('CREATE UNIQUE INDEX IF NOT EXISTS staff_veille_cle ON staff_veille(cle, niveau)');
  await sqlRaw('CREATE INDEX IF NOT EXISTS staff_veille_equipe ON staff_veille(equipe, cree_le)');
  // Arborescence de l'équipe : rattachement forcé (`parent` = nom d'une session) ou rang forcé (chef, production, qualite…).
  await sqlRaw('ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS parent text');
  await sqlRaw('ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS rang text');
  // Renouvellement automatique tant que les objectifs ne sont pas atteints (politique par équipe et par session).
  await sqlRaw('ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS auto_renouvellement jsonb');
  await sqlRaw('ALTER TABLE staff_equipes ADD COLUMN IF NOT EXISTS auto_renouvellement jsonb');
  // Origine du dernier arrêt ou de la dernière pause (humain, budget, rotation…), et arrêt différé à la fin du tour enchaîné.
  await sqlRaw('ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS arret_origine text');
  await sqlRaw('ALTER TABLE staff_sessions ADD COLUMN IF NOT EXISTS arret_demande text');
  // Notifications : celles des sessions archivées, et les « destinataire inconnu » vers un nom réservé, sont traitées.
  await sqlRaw(`UPDATE staff_notifications SET lue = true WHERE NOT lue AND (session_id IN (SELECT id FROM staff_sessions WHERE archivee)
    OR (session_id IS NOT NULL AND session_id NOT IN (SELECT id FROM staff_sessions))
    OR (type = 'destinataire_inconnu' AND titre ~ '« (systeme|système|staff) »'))`);
}

export interface SessionRow {
  id: number; nom: string; cli: 'claude' | 'codex' | 'grok'; machine: string; dossier: string;
  profil_id: string | null; profil_version: number | null; profil_json: Record<string, any>;
  mission: string; etat: string; cli_session_id: string | null; sel: string;
  equipe: string | null; projet: string | null; tache_courante: string | null;
  regles_auto: string[]; budget_tokens: number; tokens_eq: number; cout_usd: number;
  contexte_tokens: number; derniere_erreur: string | null; tour_en_cours: boolean; periode_debut: string; suivi: string | null; rotation_etat: string | null; reveils: string[]; rc_url: string | null; nuit: { de: string; a: string } | null; veille: Record<string, unknown> | null; parent: string | null; rang: string | null; auto_renouvellement: Record<string, unknown> | null; arret_origine: string | null; arret_demande: string | null; archivee: boolean; cree_le: string; maj_le: string;
}

export async function getSession(id: number): Promise<SessionRow | undefined> {
  return (await sqlRaw('SELECT * FROM staff_sessions WHERE id = $1', [id])).rows[0];
}
export async function getSessionParNom(nom: string): Promise<SessionRow | undefined> {
  return (await sqlRaw('SELECT * FROM staff_sessions WHERE nom = $1', [nom])).rows[0];
}
export async function listeSessions(avecArchives = false): Promise<SessionRow[]> {
  return (await sqlRaw(`SELECT * FROM staff_sessions ${avecArchives ? '' : 'WHERE NOT archivee'} ORDER BY id`)).rows;
}
export async function majSession(id: number, champs: Partial<Record<keyof SessionRow, unknown>>): Promise<void> {
  const cles = Object.keys(champs);
  if (!cles.length) return;
  const sets = cles.map((k, i) => `${k} = $${i + 2}`).join(', ');
  const vals = cles.map((k) => { const v = (champs as any)[k]; return v !== null && typeof v === 'object' ? JSON.stringify(v) : v; });
  await sqlRaw(`UPDATE staff_sessions SET ${sets}, maj_le = now() WHERE id = $1`, [id, ...vals]);
}
