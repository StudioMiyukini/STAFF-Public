/*
 * @id     staff.relais.types
 * @do     typer_relais
 * @role   contrat
 * @layer  relais
 * @human  Staff : contrat commun des adaptateurs de session (Claude Code, Codex, Grok) côté relais.
 */
export interface ConfigSession {
  id: number;
  nom: string;
  cli: 'claude' | 'codex' | 'grok';
  dossier: string;
  args: string[];
  env: Record<string, string>;
  consigne: string;
  reglages?: Record<string, unknown>;
  reprise: string | null;
  /** Noms des variables de secrets_env (Codex : liste blanche de l'environnement du shell). */
  noms_secrets?: string[];
  premier: string | null;
  /** Claude : nom de session Remote Control (claude.ai/code, appli mobile), ou null. */
  remote_control?: string | null;
  codex?: { model?: string; effort?: string; approvalPolicy?: string; sandbox?: string; developerInstructions?: string; reseau?: boolean; ecriture_en_plus?: string[] };
  /** Grok (CLI xAI, abonnement) : modèle, effort, mode de permission, interdits (--deny), outils (--tools), bac à sable, MCP de Claude/Cursor. */
  grok?: { model?: string; effort?: string; permission?: string; interdits?: string[]; outils?: string[]; sandbox?: string; max_turns?: number; mcp?: boolean };
}

/** Image d'un tour humain : base64 pour Claude, chemin (copie réduite) pour Codex. */
export interface ImageTour { media_type: string; data: string; chemin: string }

export type Emettre = (ev: Record<string, unknown> & { type: string }) => void;

export interface Adaptateur {
  occupe: boolean;
  demarrer(): void;
  envoyer(texte: string, messages: number[], images?: ImageTour[]): void;
  interrompre(): void;
  arreter(): void;
}
