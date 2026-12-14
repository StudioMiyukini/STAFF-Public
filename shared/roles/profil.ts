/*
 * @id     staff.roles.profil
 * @do     valider_profil_role
 * @role   donnee
 * @layer  domaine
 * @human  Staff : schéma d'un profil de rôle (CLI, modèle, effort, consigne, skills, outils, budget), validation et utilitaires purs.
 */
import { z } from 'zod';

export const CLIS = ['claude', 'codex', 'grok'] as const;
export const MODELES_CLAUDE = ['haiku', 'sonnet', 'opus'] as const;
/** Modèles interdits dans Staff (décision de l’opérateur, 29/11) : « fable » et tout claude-fable-*. */
export const MODELE_INTERDIT = /(^|[^a-z])fable([^a-z]|$)|claude-fable/i;
export const MODELES_CODEX = ['gpt-6.2-sol'] as const;
export const EFFORTS_CLAUDE = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
export const EFFORTS_CODEX = ['low', 'medium', 'high'] as const;
/** Grok (CLI xAI, abonnement X Premium) : modèles relevés par `grok models` le 2026-12-02. */
export const MODELES_GROK = ['grok-4.7', 'grok-4.7-build-fast', 'grok-4.6', 'grok-4.5'] as const;
export const EFFORTS_GROK = ['low', 'medium', 'high'] as const;
/** Modèles et efforts admis pour un CLI (claude, codex, grok). */
export function modelesPour(cli: string): readonly string[] { return cli === 'claude' ? MODELES_CLAUDE : cli === 'grok' ? MODELES_GROK : MODELES_CODEX; }
export function effortsPour(cli: string): readonly string[] { return cli === 'claude' ? EFFORTS_CLAUDE : cli === 'grok' ? EFFORTS_GROK : EFFORTS_CODEX; }
/** Modes de permission de Claude Code 2.1.322 (+ « default », accepté par la CLI). */
export const PERMISSIONS = ['default', 'manual', 'acceptEdits', 'auto', 'plan', 'dontAsk', 'bypassPermissions'] as const;
export const APPROBATIONS_CODEX = ['untrusted', 'on-request', 'never'] as const;
export const BACS_A_SABLE = ['read-only', 'workspace-write', 'danger-full-access'] as const;

const ligne = z.string().max(2000);
const outilMaison = z.object({ nom: z.string().min(1).max(80), commande: z.string().max(500), usage: z.string().max(500) });

export const profilSchema = z.object({
  $schema: z.literal('staff.profil/1').default('staff.profil/1'),
  id: z.string().regex(/^[a-z0-9][a-z0-9-]{1,47}$/, 'id : minuscules, chiffres et tirets (2 à 48)'),
  nom: z.string().min(1).max(80),
  description: z.string().max(500).default(''),
  version: z.number().int().min(1).default(1),
  etiquettes: z.array(z.string().max(40)).max(20).default([]),
  cli: z.enum(CLIS),
  modele: z.string().min(1).max(80),
  effort: z.string().min(1).max(20),
  /** Une entrée par paragraphe ; jointes par un saut de ligne au lancement. */
  consigne: z.array(ligne).max(60),
  skills: z.array(z.string().max(120)).max(60).default([]),
  /** Liste blanche des plugins (nom@marketplace) ; tous les autres sont désactivés dans la session. */
  plugins: z.array(z.string().max(120)).max(40).default([]),
  outils: z.object({
    autorises: z.array(z.string().max(300)).max(120).default([]),
    interdits: z.array(z.string().max(300)).max(120).default([]),
  }).default({ autorises: [], interdits: [] }),
  codex: z.object({
    approbation: z.enum(APPROBATIONS_CODEX),
    bac_a_sable: z.enum(BACS_A_SABLE),
    reseau: z.boolean().default(false),
    /** Dossiers inscriptibles en plus de l'espace de travail (bac à sable workspace-write), ex. ~/.codex pour un `codex exec` imbriqué. */
    ecriture_en_plus: z.array(z.string().max(300).refine((d) => /^(~\/|\/)/.test(d) && !/(^|\/)\.secrets(\/|$)|^\/(etc|root|boot|usr|bin|sbin)?\/?$|^\/(etc|usr|bin|sbin|boot)\//.test(d) && !d.includes('..'), { message: 'dossier absolu (ou ~/…), hors système et hors .secrets' })).max(10).default([]),
  }).nullable().default(null),
  permission: z.enum(PERMISSIONS).nullable().default(null),
  outils_maison: z.array(outilMaison).max(30).default([]),
  memoire: z.object({
    portee: z.array(z.string().max(120)).max(30).default([]),
    prechargement: z.enum(['index', 'aucun']).default('index'),
  }).default({ portee: [], prechargement: 'index' }),
  budget: z.object({
    tokens_session: z.number().int().min(0).max(1e9),
    tokens_tache: z.number().int().min(0).max(1e9),
  }),
  rotation: z.object({ seuil_contexte: z.number().min(0.1).max(0.95) }).default({ seuil_contexte: 0.5 }),
  machine: z.string().max(60).default('srv'),
  env: z.record(z.string().regex(/^[A-Z_][A-Z0-9_]*$/), z.string().max(500)).default({}),
  /**
   * Variables d'environnement lues par le hub dans un fichier de secret (jamais la valeur dans le profil,
   * jamais en argument). Chemin limité aux dossiers .secrets.
   */
  /** Rôles en lecture seule (auditeur, relecteur) : seuls fichiers qu'ils peuvent écrire, relatifs à leur dossier (ex. AUDIT.md). */
  ecriture_seule: z.array(z.string().min(1).max(300)).max(20).default([]),
  /** Outils intégrés chargés par Claude Code (--tools) : liste minimale par rôle, pour un contexte de départ léger. Vide = tous. */
  outils_cli: z.array(z.string().regex(/^\w{2,40}$/)).max(30).default([]),
  secrets_env: z.record(
    z.string().regex(/^[A-Z_][A-Z0-9_]*$/),
    z.string().regex(/^(\/opt\/staff\/\.secrets|\/opt\/staff\/\.secrets-2)\/[A-Za-z0-9._-]+$/, 'chemin hors des dossiers .secrets'),
  ).default({}),
}).superRefine((p, ctx) => {
  const modeles = modelesPour(p.cli);
  const efforts = effortsPour(p.cli);
  // Un nom complet de modèle Claude (claude-…) reste permis : la CLI l'accepte.
  if (!modeles.includes(p.modele) && !(p.cli === 'claude' && p.modele.startsWith('claude-'))) {
    ctx.addIssue({ code: 'custom', path: ['modele'], message: `modèle inconnu pour ${p.cli} : ${p.modele}` });
  }
  if (MODELE_INTERDIT.test(p.modele) || Object.values(p.env).some((v) => MODELE_INTERDIT.test(String(v)))) ctx.addIssue({ code: 'custom', path: ['modele'], message: 'modèle interdit dans Staff (fable)' });
  if (!efforts.includes(p.effort)) ctx.addIssue({ code: 'custom', path: ['effort'], message: `effort invalide pour ${p.cli} : ${p.effort}` });
  if (p.cli === 'codex' && !p.codex) ctx.addIssue({ code: 'custom', path: ['codex'], message: 'un profil codex exige approbation et bac à sable' });
  if (p.cli === 'claude' && !p.permission) ctx.addIssue({ code: 'custom', path: ['permission'], message: 'un profil claude exige un mode de permission' });
  // Politique « full auto » (29/11) : le mode plan attend une validation humaine (ExitPlanMode) et bloque la session.
  if (p.permission === 'plan') ctx.addIssue({ code: 'custom', path: ['permission'], message: 'le mode plan bloque le full auto : utilise « default » et, pour un rôle en lecture seule, ecriture_seule' });
  for (const k of Object.keys(p.env)) {
    if (/TOKEN|SECRET|PASSWORD|KEY/.test(k)) ctx.addIssue({ code: 'custom', path: ['env', k], message: 'pas de secret dans un profil' });
  }
});

export type Profil = z.output<typeof profilSchema>;
export type ProfilEntree = z.input<typeof profilSchema>;

export const communSchema = z.object({
  $schema: z.literal('staff.commun/1').default('staff.commun/1'),
  version: z.number().int().min(1).default(1),
  description: z.string().default(''),
  regles: z.array(ligne).max(40),
});
export type Commun = z.output<typeof communSchema>;

/** Valide un profil ; renvoie le profil normalisé ou la liste des erreurs lisibles. */
export function validerProfil(brut: unknown): { ok: true; profil: Profil } | { ok: false; erreurs: string[] } {
  const r = profilSchema.safeParse(brut);
  if (r.success) return { ok: true, profil: r.data };
  return { ok: false, erreurs: r.error.issues.map(i => `${i.path.join('.') || '(racine)'} : ${i.message}`) };
}

/**
 * Estimation grossière du nombre de tokens d'un texte (≈ 3,6 caractères par token
 * pour du français avec un peu de code). Suffit pour comparer des consignes.
 */
export function estimerTokens(texte: string): number {
  const t = texte.trim();
  return t ? Math.ceil(t.length / 3.6) : 0;
}

export function texteConsigne(lignes: readonly string[]): string {
  return lignes.map(l => l.trimEnd()).filter(l => l.length > 0).join('\n');
}

/** Sérialisation à clés triées : jsonb (Postgres) ne garde pas l'ordre des clés. */
export function jsonStable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(jsonStable).join(',')}]`;
  if (v && typeof v === 'object') {
    return `{${Object.keys(v).sort().map(k => `${JSON.stringify(k)}:${jsonStable((v as Record<string, unknown>)[k])}`).join(',')}}`;
  }
  return JSON.stringify(v) ?? 'null';
}

/** Champs de premier niveau qui diffèrent entre deux versions (pour l'historique). */
export function champsModifies(a: Record<string, unknown>, b: Record<string, unknown>): string[] {
  const cles = new Set([...Object.keys(a), ...Object.keys(b)]);
  cles.delete('version');
  return [...cles].filter(k => jsonStable(a[k]) !== jsonStable(b[k])).sort();
}

/** Copie d'un profil sous un nouvel id (version remise à 1). */
export function dupliquerProfil(p: Profil, nouvelId: string, nouveauNom?: string): Profil {
  const copie = structuredClone(p);
  copie.id = nouvelId;
  copie.nom = nouveauNom ?? `${p.nom} (copie)`;
  copie.version = 1;
  return copie;
}

/**
 * Profil LIBRE (inline, sans rôle) : mêmes champs et mêmes contraintes que les rôles, tous facultatifs, aucun champ inconnu ;
 * `consigne` peut être un texte. Les règles de sécurité du schéma des rôles s'appliquent (fable, plan, secrets dans env,
 * chemins de secrets_env, ecriture_en_plus). Le profil saisi est validé, pas réécrit (pas de défauts ajoutés).
 */
export function validerProfilLibre(brut: unknown): { ok: true } | { ok: false; erreurs: string[] } {
  const base = (profilSchema as unknown as z.ZodEffects<z.AnyZodObject>).innerType();
  const schema = base.partial().extend({ consigne: z.union([z.string().max(20_000), z.array(ligne).max(60)]).optional() }).strict();
  const r = schema.safeParse(brut);
  if (!r.success) return { ok: false, erreurs: r.error.issues.map((i) => `${i.path.join('.') || '(racine)'} : ${i.message}`) };
  const p = r.data as Record<string, any>;
  const erreurs: string[] = [];
  if (p.cli && p.modele) {
    const modeles = modelesPour(p.cli);
    if (!modeles.includes(p.modele) && !(p.cli === 'claude' && String(p.modele).startsWith('claude-'))) erreurs.push(`modele : modèle inconnu pour ${p.cli} : ${p.modele}`);
  }
  if (MODELE_INTERDIT.test(String(p.modele ?? '')) || Object.values(p.env ?? {}).some((v) => MODELE_INTERDIT.test(String(v)))) erreurs.push('modele : modèle interdit dans Staff (fable)');
  if (p.permission === 'plan') erreurs.push('permission : le mode plan bloque le full auto');
  for (const k of Object.keys(p.env ?? {})) if (/TOKEN|SECRET|PASSWORD|KEY/.test(k)) erreurs.push(`env.${k} : pas de secret dans un profil`);
  if (p.cli === 'codex' && !p.codex) erreurs.push('codex : un profil codex exige approbation et bac à sable');
  return erreurs.length ? { ok: false, erreurs } : { ok: true };
}
