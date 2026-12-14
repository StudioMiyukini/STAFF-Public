/*
 * @id     staff.shared.env_noms
 * @do     filtrer_noms_variables
 * @role   securite
 * @layer  domaine
 * @human  Staff : règle unique des noms de variables d'environnement des sessions (hub et relais) — liste blanche de forme, familles de détournement refusées.
 */

/** Familles qui détournent un processus ou ses sous-processus (chemins, chargeurs, interpréteurs, proxys, identifiants, modèles). */
export const NOM_ENV_INTERDIT = /^(PATH|HOME|SHELL|ENV|BASH_ENV|IFS|GCONV_PATH|TMPDIR|LD_\w*|DYLD_\w*|NODE_\w*|NPM_\w*|PYTHON\w*|PERL\w*|RUBY\w*|GIT_\w*|SSH_\w*|\w*_PROXY|NO_PROXY|ANTHROPIC_\w*|CLAUDE\w*|OPENAI_\w*|CODEX_\w*|EQ_\w*)$/i;

/** Variables posées par Staff lui-même (jamais fournies par une session ou un profil, sauf DISABLE_AUTO_MEMORY des rôles). */
export const ENV_INTERNES = new Set(['EQ_HUB', 'EQ_SESSION', 'EQ_TOKEN', 'CLAUDE_CODE_DISABLE_AUTO_MEMORY', 'CLAUDE_CODE_DISABLE_CLAUDE_MDS', 'CLAUDE_CODE_SUBAGENT_MODEL']);

/** Nom de variable acceptable pour une session : MAJUSCULES applicatives, hors familles de détournement. */
export function nomEnvPermis(k: string): boolean {
  return /^[A-Z][A-Z0-9_]{1,40}$/.test(k) && !NOM_ENV_INTERDIT.test(k);
}
