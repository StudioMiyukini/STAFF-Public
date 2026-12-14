/*
 * @id     cmscore.lib_glossary_data
 * @do     definir_types_glossary_term
 * @role   donnee
 * @layer  ui
 * @human  client — module « glossary-data ».
 */
// -----------------------------------------------------------------------------
// Glossaire du site.
//
// La mecanique est generique : les termes definis ici sont
//   - rendus par <Glossary /> sur la page /glossaire,
//   - indexes par la palette de recherche (Ctrl+K),
//   - auto-lies dans le contenu riche (un acronyme en majuscules devient un lien).
//
// Ce fichier est le SEUL a editer pour alimenter le glossaire d'un projet.
// Laisse GLOSSARY vide si le site n'a pas besoin de glossaire : la page et
// l'indexation se comportent alors comme si la fonctionnalite etait absente.
// -----------------------------------------------------------------------------

export interface GlossaryTerm {
  acronym: string;
  name: string;
  category: string;
  /** Accepte du HTML simple (<strong>, <em>, <code>). */
  definition: string;
  tags: string[];
  aliases?: string[];
  links?: Array<{ label: string; href: string }>;
}

/** Ancre stable d'un terme (pour le partage de lien et le deep-linking). */
export function glossarySlug(acronym: string): string {
  return acronym.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

/** Rubriques du glossaire. La cle doit correspondre au champ `category` d'un terme. */
export const GLOSSARY_CATEGORIES: Array<{ key: string; label: string }> = [
  { key: 'general', label: 'General' },
];

/**
 * Les termes du glossaire.
 * Exemple de forme attendue :
 *
 *   { acronym: 'API', name: 'Application Programming Interface',
 *     category: 'general', tags: ['technique'],
 *     definition: 'Interface permettant a deux logiciels de <strong>dialoguer</strong>.' }
 */
export const GLOSSARY: GlossaryTerm[] = [];

/**
 * Synonymes pris en compte par la recherche.
 * Cle = valeur exacte du champ `acronym`.
 * Ex. : { 'API': ['interface', 'endpoint'] }
 */
export const GLOSSARY_ALIASES: Record<string, string[]> = {};

/**
 * Renvois « En savoir plus » affiches dans la carte depliee d'un terme.
 * Cle = valeur exacte du champ `acronym`.
 * Ex. : { 'API': [{ label: 'Notre documentation', href: '/pages/api' }] }
 */
export const GLOSSARY_LINKS: Record<string, Array<{ label: string; href: string }>> = {};
