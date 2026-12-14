/*
 * @id     staff.roles.lancement
 * @do     construire_lancement_session
 * @role   orchestration
 * @layer  domaine
 * @human  Staff : traduit un profil de rôle + une mission en arguments CLI (claude), paramètres app-server (codex) ou réglages du CLI grok. Fonction pure.
 */
import communJson from '../../roles/_commun.json';
import { communSchema, texteConsigne, type Commun, type Profil } from './profil';

export const COMMUN_DEFAUT: Commun = communSchema.parse(communJson);

export interface Mission {
  texte: string;
  projet?: string | null;
}

export interface LancementClaude {
  cli: 'claude';
  args: string[];
  env: Record<string, string>;
  consigne: string;
  budget: { tokens_session: number; tokens_tache: number };
  /** À fusionner dans le fichier --settings de la session (liste blanche des plugins). */
  reglages: { enabledPlugins: Record<string, boolean> };
  rotation: { seuil_contexte: number };
}

export interface LancementCodex {
  cli: 'codex';
  model: string;
  effort: string;
  approvalPolicy: string;
  sandbox: string;
  reseau: boolean;
  ecriture_en_plus: string[];
  developerInstructions: string;
  env: Record<string, string>;
  consigne: string;
  budget: { tokens_session: number; tokens_tache: number };
  rotation: { seuil_contexte: number };
}

export interface LancementGrok {
  cli: 'grok';
  model: string;
  effort: string;
  /** Mode de permission du CLI grok (défaut bypassPermissions : full auto, interdits du profil en --deny). */
  permission: string | null;
  interdits: string[];
  env: Record<string, string>;
  consigne: string;
  budget: { tokens_session: number; tokens_tache: number };
  rotation: { seuil_contexte: number };
}

export type Lancement = LancementClaude | LancementCodex | LancementGrok;

/** Remplace {projet} dans la portée mémoire ; retire les entrées vides. */
export function porteeMemoire(p: Profil, projet?: string | null): string[] {
  const ids = p.memoire.portee.map(id => id.replaceAll('{projet}', projet ? (projet.startsWith('mem.') ? projet : `mem.project.${projet}`) : ''));
  return [...new Set(ids.filter(id => id && !id.endsWith('.') && !id.includes('{')))];
}

/**
 * Consigne de rôle = règles communes + consigne du rôle + outils + mémoire + mission.
 * Tout ce qui précède la mission est identique d'une session à l'autre du même rôle
 * (préfixe stable pour le cache de prompt). La mécanique du protocole eq est ajoutée
 * devant par l'adaptateur de session.
 */
export function consigneComplete(p: Profil, mission: Mission | string, commun: Commun = COMMUN_DEFAUT): string {
  const m: Mission = typeof mission === 'string' ? { texte: mission } : mission;
  // « Rôle : X. » seulement si la consigne ne se présente pas déjà (« Tu es … ») : doublon évité (économie de tokens).
  const presente = /^\s*Tu es\b/i.test(p.consigne[0] ?? '');
  const blocs: string[] = [texteConsigne(commun.regles), ...(presente ? [] : [`Rôle : ${p.nom}.`]), texteConsigne(p.consigne)];
  const maison = p.outils_maison.filter(o => o.nom !== 'eq');
  if (maison.length) blocs.push(['Outils maison (par le shell) :', ...maison.map(o => `- ${o.nom} : ${o.commande} — ${o.usage}`)].join('\n'));
  if (p.skills.length) blocs.push(`Skills utiles : ${p.skills.join(', ')}.`);
  const mem = porteeMemoire(p, m.projet);
  // `eq mem` arrive en phase 3 ; d'ici là, les fiches MSCM se trouvent par grep de leur @id.
  if (mem.length) blocs.push(`Mémoire à consulter d'abord (fiches de /opt/staff/memoire, grep « @id <id> ») : ${mem.join(', ')}.`);
  if (m.texte.trim()) blocs.push(`Mission :\n${m.texte.trim()}`);
  return blocs.join('\n\n');
}

export function construireLancement(p: Profil, mission: Mission | string, commun: Commun = COMMUN_DEFAUT): Lancement {
  const consigne = consigneComplete(p, mission, commun);
  const budget = { ...p.budget };
  const rotation = { ...p.rotation };
  if (p.cli === 'codex') {
    const c = p.codex ?? { approbation: 'on-request' as const, bac_a_sable: 'workspace-write' as const, reseau: false, ecriture_en_plus: [] as string[] };
    return {
      cli: 'codex', model: p.modele, effort: p.effort,
      approvalPolicy: c.approbation, sandbox: c.bac_a_sable, reseau: c.reseau, ecriture_en_plus: c.ecriture_en_plus ?? [],
      developerInstructions: consigne, env: { ...p.env }, consigne, budget, rotation,
    };
  }
  if (p.cli === 'grok') {
    // Règles d'interdiction au format « Outil(motif) » (Bash(rm*), Edit(.env)…), comprises telles quelles par grok --deny.
    return { cli: 'grok', model: p.modele, effort: p.effort, permission: p.permission, interdits: [...p.outils.interdits], env: { ...p.env }, consigne, budget, rotation };
  }
  const args = ['--model', p.modele, '--effort', p.effort, '--permission-mode', p.permission ?? 'default'];
  // Contexte de départ léger : seulement les outils utiles au rôle, et pas de liste de skills si le rôle n'en a pas.
  if (p.outils_cli?.length) args.push('--tools', p.outils_cli.join(','));
  if (!p.skills.length) args.push('--disable-slash-commands');
  if (p.outils.autorises.length) args.push('--allowedTools', ...p.outils.autorises);
  if (p.outils.interdits.length) args.push('--disallowedTools', ...p.outils.interdits);
  const enabledPlugins: Record<string, boolean> = {};
  for (const pl of p.plugins) enabledPlugins[pl] = true;
  return {
    cli: 'claude', args, env: { CLAUDE_CODE_DISABLE_AUTO_MEMORY: '1', ...p.env },
    consigne, budget, reglages: { enabledPlugins }, rotation,
  };
}
