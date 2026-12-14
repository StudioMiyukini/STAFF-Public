/*
 * @id     staff.shared.saisie
 * @do     normaliser_saisies_et_erreurs
 * @role   validation
 * @layer  partage
 * @human  Staff : normalisation des noms saisis (session, équipe) et traduction en français lisible des erreurs zod, communes au client et au serveur.
 */

/** Nom de session ou d'équipe : minuscules, sans accents, « - » pour tout le reste, tirets fusionnés, borné (31 par défaut). */
export function normaliserNom(brut: unknown, max = 31): string {
  const s = String(brut ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/œ/gi, 'oe').replace(/æ/gi, 'ae').replace(/ß/g, 'ss')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+/, '');
  // Un nom commence par une lettre (règle des sessions) : « 2e-equipe » → « s-2e-equipe ».
  const lettre = /^[0-9]/.test(s) ? `s-${s}` : s;
  return lettre.slice(0, max).replace(/-+$/, '');
}

/** Nom proposé à partir du rôle et de l'équipe, rendu unique par un suffixe (-2, -3…) si besoin. */
export function proposerNom(role: string | null | undefined, equipe: string | null | undefined, pris: Iterable<string>, max = 31): string {
  const occupes = new Set(pris);
  const eq = normaliserNom(equipe ?? '', 14);
  const ro = normaliserNom(role || 'session', 16);
  const base = normaliserNom(eq && !ro.startsWith(eq) ? `${eq}-${ro}` : ro, max) || 'session';
  return rendreUnique(base, occupes, max);
}
export function rendreUnique(base: string, occupes: Set<string>, max = 31): string {
  if (!occupes.has(base)) return base;
  for (let i = 2; i < 1000; i++) {
    const suffixe = `-${i}`;
    const nom = base.slice(0, max - suffixe.length).replace(/-+$/, '') + suffixe;
    if (!occupes.has(nom)) return nom;
  }
  return base;
}

// ───────────────────────── Erreurs zod en français ─────────────────────────
export interface IssueZod { code?: string; path?: Array<string | number>; message?: string; minimum?: number | bigint; maximum?: number | bigint; type?: string; received?: unknown; expected?: unknown; options?: unknown[]; validation?: unknown; keys?: string[] }

const LIBELLES: Record<string, string> = {
  nom: 'Nom', dossier: 'Dossier', mission: 'Mission', equipe: 'Équipe', projet: 'Projet', budget_tokens: 'Budget', budget: 'Budget',
  profil_id: 'Rôle', profil: 'Rôle', reveils: 'Réveils', nuit: 'Nuit', texte: 'Texte', titre: 'Titre', assigne: 'Assigné à', corps: 'Message',
  secrets_env: 'Secrets', env: 'Variables', suivi: 'Fichier de suivi', motif: 'Motif', commande: 'Commande', decision: 'Décision',
};
/** Messages zod par défaut (anglais) : à traduire d'après le code. Les messages écrits dans les schémas sont gardés. */
const ANGLAIS = /^(Required|Expected|Invalid|String must|Number must|Array must|Unrecognized|Too (small|big)|Value must|Should be)/;

function traduire(i: IssueZod): string {
  const n = (x: unknown) => Number(x);
  switch (i.code) {
    case 'invalid_type': return i.received === 'undefined' || i.received === 'null' ? 'obligatoire' : i.expected === 'number' ? 'nombre attendu' : 'valeur du mauvais type';
    case 'too_small':
      if (i.type === 'string') return n(i.minimum) <= 1 ? 'obligatoire' : `au moins ${n(i.minimum)} caractères`;
      if (i.type === 'array') return `au moins ${n(i.minimum)} élément${n(i.minimum) > 1 ? 's' : ''}`;
      return `au moins ${n(i.minimum)}`;
    case 'too_big':
      if (i.type === 'string') return `${n(i.maximum)} caractères au plus`;
      if (i.type === 'array') return `${n(i.maximum)} éléments au plus`;
      return `${n(i.maximum)} au plus`;
    case 'invalid_string': return i.validation === 'url' ? 'adresse invalide' : i.validation === 'email' ? 'adresse e-mail invalide' : 'format invalide';
    case 'invalid_enum_value': return `valeur attendue : ${(i.options ?? []).join(', ')}`;
    case 'invalid_literal': return 'valeur inattendue';
    case 'unrecognized_keys': return `champ inconnu : ${(i.keys ?? []).join(', ')}`;
    default: return 'valeur invalide';
  }
}

/** Issues zod → message lisible (« Nom : … ; Budget : … ») et message par champ (clé = premier segment du chemin). */
export function traduireIssues(issues: IssueZod[]): { message: string; champs: Record<string, string> } {
  const champs: Record<string, string> = {};
  for (const i of issues) {
    const cle = String(i.path?.[0] ?? '');
    let texte = i.message && !ANGLAIS.test(i.message) ? i.message : traduire(i);
    // Messages de schéma déjà préfixés (« nom : … ») : on retire le préfixe, le libellé est ajouté à l'affichage.
    texte = texte.replace(new RegExp(`^${cle}\\s*:\\s*`, 'i'), '');
    if (!champs[cle]) champs[cle] = texte;
  }
  const message = Object.entries(champs).map(([k, v]) => (k ? `${LIBELLES[k] ?? k} : ${v}` : v)).join(' ; ') || 'Données invalides';
  return { message, champs };
}

/** Texte d'erreur brut (ex. message d'une ZodError = JSON des issues) → message lisible, ou null s'il n'est pas reconnu. */
export function lireErreurZod(texte: string): { message: string; champs: Record<string, string> } | null {
  const t = texte.trim();
  if (!t.startsWith('[')) return null;
  try {
    const issues = JSON.parse(t);
    if (Array.isArray(issues) && issues.every((x) => x && typeof x === 'object' && ('code' in x || 'message' in x))) return traduireIssues(issues);
  } catch { /* pas du JSON */ }
  return null;
}
export const libelleChamp = (cle: string) => LIBELLES[cle] ?? cle;
