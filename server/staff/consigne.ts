/*
 * @id     staff.consigne
 * @do     composer_consigne_systeme
 * @role   prompting
 * @layer  domaine
 * @human  Staff : consigne commune (mécanique du protocole eq, oreilles, bouche, provenance), placée en tête et stable pour le cache ; substitution des variables $EQ_SESSION/$EQ_EQUIPE/$EQ_ROLE/$EQ_DOSSIER (jamais EQ_TOKEN) ; ligne de reprise après rotation ou renouvellement (« continue tes tâches ouvertes ; relis suivi-<rôle>.md »).
 */

export const CONSIGNE_COMMUNE = `# Staff — protocole (session $EQ_SESSION)
- Oreilles : messages reçus entre deux tours, une ligne chacun (« ✉#n de→moi … ») ; \`eq lire n\` seulement si utile. Ne réponds pas aux accusés.
- Bouche (gratuite) : \`>> dest: texte\` (dest = session de ton équipe, @rôle, humain) ; \`>> #n: …\` répond ; \`>> T12 fait: …\` clôt une tâche ; \`>> T12 bloque: attend T11\` (Staff te préviendra).
- eq : dire, rep, lire, boite, qui, humain, tache nouvelle|T<n> fait|bloque|note, taches, montrer, capture.
- Action interdite = refus (⛔) : n'insiste pas. Budget de tokens compté ; au-delà, pause.`;

/** Assemble la consigne système : [commune][règles du rôle][consigne du rôle][mission]. */
export function composerConsigne(parties: { regles?: string; role?: string; mission?: string }): string {
  return [CONSIGNE_COMMUNE, parties.regles, parties.role, parties.mission ? `# Mission\n${parties.mission}` : '']
    .filter((s) => s && s.trim()).join('\n\n');
}

/**
 * Variables substituées dans les consignes et les instructions envoyées aux sessions (ST-2) : `$EQ_SESSION` ou `${EQ_SESSION}`,
 * `$EQ_EQUIPE`, `$EQ_ROLE`, `$EQ_DOSSIER`. Liste blanche : `EQ_TOKEN`, `EQ_HUB` et toute autre variable restent telles quelles
 * (jamais un secret dans le texte d'une consigne). Pur.
 */
export const VARIABLES_CONSIGNE = ['EQ_SESSION', 'EQ_EQUIPE', 'EQ_ROLE', 'EQ_DOSSIER'] as const;
export type VariablesConsigne = Partial<Record<(typeof VARIABLES_CONSIGNE)[number], string | null | undefined>>;
export function substituerVariables(texte: string, vars: VariablesConsigne): string {
  const v = vars as Record<string, string | null | undefined>;
  const val = (k: string, brut: string) => ((VARIABLES_CONSIGNE as readonly string[]).includes(k) && v[k] ? String(v[k]) : brut);
  return texte.replace(/\$\{(EQ_[A-Z_]+)\}|\$(EQ_[A-Z_]+)(?![A-Z_])/g, (brut, a, b) => val(a ?? b, brut));
}

/** Début de la ligne de reprise ajoutée à la mission d'une session renouvelée (une seule, jamais empilée). */
export const DEBUT_REPRISE = 'Tu reprends le rôle de la session précédente';
/** Fichier de suivi par défaut d'une session : `suivi-<rôle>.md`, rôle = nom sans le préfixe d'équipe (demo-cm → suivi-cm.md). */
export function suiviParDefaut(nom: string, equipe?: string | null): string {
  const pref = equipe ? equipe.split('-')[0] + '-' : '';
  const role = pref && nom.startsWith(pref) && nom.length > pref.length ? nom.slice(pref.length) : nom;
  return `suivi-${role}.md`;
}
/**
 * Ligne de reprise après une rotation de contexte ou un renouvellement (ST-3) : « continue tes tâches ouvertes ; relis
 * suivi-<rôle>.md », suivie d'une note courte (motif, tâches ouvertes). Pur.
 */
export function ligneReprise(suivi: string, note = ''): string {
  const n = note.replace(/\s+/g, ' ').trim().slice(0, 600);
  return `${DEBUT_REPRISE} : continue tes tâches ouvertes ; relis ${suivi} (fait, en cours, prochain pas), puis \`eq taches\` pour la liste à jour.${n ? ' ' + n : ''}`;
}
/** Premier tour d'une session neuve : reprise (mission avec ligne de reprise) ou commencement. Pur. */
export function premierTour(mission: string | null | undefined): string | null {
  if (!mission) return null;
  const l = mission.split('\n').find((x) => x.startsWith(DEBUT_REPRISE));
  return l ? `Reprise après rotation ou renouvellement. ${l.slice(DEBUT_REPRISE.length).replace(/^\s*:\s*/, '').replace(/^./, (c) => c.toUpperCase())} Rends compte brièvement.` : 'Commence ta mission. Rends compte brièvement.';
}

