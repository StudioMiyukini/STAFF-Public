/*
 * @id     cmscore.capabilities
 * @do     definir_types_capability_group
 * @role   orchestration
 * @layer  domaine
 * @human  partagé — module « capabilities ».
 */
// ─────────────────────────────────────────────────────────────────────────────
// CMS-MASTER — registre des capacités
//
// Source de vérité UNIQUE, partagée client/serveur, de tout ce que le socle sait
// faire. Trois niveaux :
//
//   1. CORE_CAPABILITIES  — le noyau. Toujours actif, jamais désactivable.
//   2. FEATURES           — les modules activables (les « toggles »).
//   3. PROFILES           — des presets de modules par type de projet.
//
// Ajouter un module = ajouter une entrée dans FEATURES + le déclarer dans les
// profils concernés. Rien d'autre n'est codé en dur : la navigation admin, la
// page /admin/features, la doc générée et les gardes serveur lisent ce fichier.
// ─────────────────────────────────────────────────────────────────────────────

// ===== Groupes fonctionnels =====

export type CapabilityGroup = 'contenu' | 'diffusion' | 'commerce' | 'relation' | 'communaute' | 'exploitation';

export const CAPABILITY_GROUPS: Array<{ key: CapabilityGroup; label: string; description: string }> = [
  { key: 'contenu', label: 'Contenu', description: 'Ce que l’on publie : pages, articles, médias, notes.' },
  { key: 'diffusion', label: 'Diffusion', description: 'Comment le contenu sort du site : SEO, flux, e-mail, redirections.' },
  { key: 'commerce', label: 'Commerce', description: 'Vendre : catalogue, panier, commandes, devis.' },
  { key: 'relation', label: 'Relation', description: 'Collecter et gérer les personnes : comptes, formulaires.' },
  { key: 'communaute', label: 'Communauté', description: 'Animer : forum, agenda, plannings, commentaires.' },
  { key: 'exploitation', label: 'Exploitation', description: 'Tenir le site dans la durée : équipe, traçabilité, sauvegardes.' },
];

// ===== 1. Noyau (toujours actif) =====

export interface CoreCapabilityDef {
  key: string;
  label: string;
  icon: string;
  group: CapabilityGroup;
  description: string;
  /** Routes d'administration ouvertes par la capacité. */
  adminRoutes: string[];
  /** Préfixes d'API servis par la capacité. */
  api: string[];
  /** Tables du modèle de données possédées par la capacité. */
  tables: string[];
}

/** Le noyau : présent dans TOUT projet dérivé, sans condition ni réglage. */
export const CORE_CAPABILITIES: CoreCapabilityDef[] = [
  {
    key: 'pages', label: 'Pages & page builder', icon: '📄', group: 'contenu',
    description: 'Pages éditées au choix en texte riche ou en blocs (hero, colonnes, galerie, CTA, accordéon…), servies à la racine (/ma-page) avec rendu initial injecté dans le HTML. Chaque page porte son référencement propre, sa date de mise en ligne et passe par la corbeille avant suppression définitive.',
    adminRoutes: ['/admin/pages', '/admin/pages/new', '/admin/pages/$id/edit'],
    api: ['/api/admin/pages', '/api/public/pages'],
    tables: ['pages'],
  },
  {
    key: 'menus', label: 'Menus de navigation', icon: '🧭', group: 'contenu',
    description: 'Entrées de navigation ordonnables, pointant vers des pages CMS ou des URL externes.',
    adminRoutes: ['/admin/menus', '/admin/menus/new', '/admin/menus/$id/edit'],
    api: ['/api/admin/menus', '/api/public/menus'],
    tables: ['menu_items'],
  },
  {
    key: 'media', label: 'Médiathèque', icon: '🖼️', group: 'contenu',
    description: 'Dépôt de fichiers (upload base64, 16 Mo max), sélecteur réutilisable dans tous les éditeurs, texte alternatif porté par le média lui-même. Servis avec CSP « sandbox » pour neutraliser SVG/HTML piégés.',
    adminRoutes: ['/admin/media'],
    api: ['/api/admin/media'],
    tables: ['media'],
  },
  {
    key: 'search', label: 'Recherche & palette', icon: '⌕', group: 'contenu',
    description: 'Recherche plein texte sur tout le contenu publié, exposée côté public (/recherche) et côté admin par la palette Ctrl+K.',
    adminRoutes: [],
    api: ['/api/public/search'],
    tables: [],
  },
  {
    key: 'theme', label: 'Thème & marque', icon: '🎨', group: 'contenu',
    description: 'Palettes claire et sombre, typographie, arrondis, logo, favicon, CSS libre. Appliqué en variables CSS, modifiable sans redéploiement.',
    adminRoutes: ['/admin/theme'],
    api: ['/api/admin/theme', '/api/public/theme'],
    tables: ['settings'],
  },
  {
    key: 'email', label: 'E-mails transactionnels', icon: '✉️', group: 'diffusion',
    description: 'Envoi SMTP, modèles réutilisables, journal des envois. Sans SMTP configuré, les messages sont journalisés sans être expédiés.',
    adminRoutes: ['/admin/email', '/admin/email-templates'],
    api: ['/api/admin/email'],
    tables: ['email_logs', 'email_templates'],
  },
  {
    key: 'dashboard', label: 'Tableau de bord', icon: '🏠', group: 'exploitation',
    description: 'Chiffres clés et activité récente, filtrés selon les modules actifs.',
    adminRoutes: ['/admin'],
    api: ['/api/admin/dashboard'],
    tables: [],
  },
  {
    key: 'access', label: 'Contrôle d’accès du site', icon: '🔒', group: 'exploitation',
    description: 'Deux verrous cumulables : site privé (mot de passe unique partagé) et espace membres (seul l’accueil reste public). Appliqués côté serveur avant toute lecture de contenu.',
    adminRoutes: ['/admin/performance'],
    api: ['/api/site-access', '/api/admin/site'],
    tables: ['settings'],
  },
  {
    key: 'performance', label: 'Performance & sécurité', icon: '🛡️', group: 'exploitation',
    description: 'Cache mémoire des réponses publiques (TTL réglable, purge auto à l’écriture), en-têtes CSP/HSTS/X-Frame-Options, limitation de débit, sessions persistées en base.',
    adminRoutes: ['/admin/performance'],
    api: ['/api/admin/cache', '/api/admin/security'],
    tables: ['sessions'],
  },
  {
    key: 'backup', label: 'Sauvegarde & export', icon: '💾', group: 'exploitation',
    description: 'Export ZIP complet (base + médias) et réimport dans une autre instance. Permet de dupliquer un site entier en deux commandes.',
    adminRoutes: ['/admin/backup'],
    api: ['/api/admin/backup'],
    tables: [],
  },
];

// ===== 2. Modules activables =====

export type FeatureKey =
  // contenu
  | 'blog' | 'notes' | 'glossary' | 'revisions'
  // diffusion
  | 'seo' | 'redirects' | 'newsletter'
  // commerce
  | 'shop' | 'quotes'
  // relation
  | 'accounts' | 'forms'
  // communauté
  | 'events' | 'planning' | 'forum' | 'comments'
  // exploitation
  | 'users' | 'audit';

export interface FeatureDef {
  key: FeatureKey;
  label: string;
  description: string;
  icon: string;
  group: CapabilityGroup;
  /** Valeur si le projet n'a jamais tranché (base neuve sans manifeste). */
  default: boolean;
  /** Modules dont celui-ci dépend : si l'un est éteint, celui-ci est éteint de fait. */
  requires?: FeatureKey[];
  /** Routes publiques ouvertes par le module (fermées quand il est éteint). */
  publicRoutes: string[];
  /** Routes d'administration ouvertes par le module. */
  adminRoutes: string[];
  /** Préfixes d'API servis par le module. */
  api: string[];
  /** Tables du modèle de données possédées par le module. */
  tables: string[];
}

/** Catalogue des modules activables depuis /admin/features. */
export const FEATURES: FeatureDef[] = [
  // ── Contenu ───────────────────────────────────────────────────────────────
  {
    key: 'blog', label: 'Blog / Actualités', icon: '📰', group: 'contenu', default: false,
    description: 'Articles publics rédigés au page builder, classés par catégorie, avec article mis en avant, publication programmée, corbeille et flux RSS.',
    publicRoutes: ['/blog', '/blog/$slug', '/blog/categorie/$cat'],
    adminRoutes: ['/admin/posts', '/admin/posts/new', '/admin/posts/$id/edit'],
    api: ['/api/admin/posts', '/api/public/posts'],
    tables: ['posts'],
  },
  {
    key: 'notes', label: 'Notes internes', icon: '🗒️', group: 'contenu', default: true,
    description: 'Bloc-notes de l’équipe organisé en dossiers, avec épinglage, couleurs et archivage. Une note peut être insérée dans une page publique.',
    publicRoutes: [],
    adminRoutes: ['/admin/notes'],
    api: ['/api/admin/notes'],
    tables: ['notes', 'note_folders'],
  },
  {
    key: 'glossary', label: 'Glossaire', icon: '📖', group: 'contenu', default: false,
    description: 'Définitions infobulles injectées automatiquement dans le contenu publié. Alimenté par client/src/lib/glossary-data.ts.',
    publicRoutes: [],
    adminRoutes: [],
    api: [],
    tables: [],
  },
  {
    key: 'revisions', label: 'Historique de contenu', icon: '🕘', group: 'contenu', default: true,
    description: 'Instantané automatique à chaque enregistrement d’une page ou d’un article, avec comparaison et restauration en un clic. Rétention réglable.',
    publicRoutes: [],
    adminRoutes: ['/admin/revisions/$type/$id'],
    api: ['/api/admin/revisions'],
    tables: ['revisions'],
  },

  // ── Diffusion ─────────────────────────────────────────────────────────────
  {
    key: 'seo', label: 'SEO & découvrabilité', icon: '🔍', group: 'diffusion', default: true,
    description: 'sitemap.xml et robots.txt générés depuis le contenu publié, flux RSS, balises OpenGraph/Twitter. Titre, description, image de partage et « ne pas indexer » se règlent globalement puis, si besoin, page par page.',
    publicRoutes: ['/sitemap.xml', '/robots.txt', '/feed.xml'],
    adminRoutes: ['/admin/seo'],
    api: ['/api/admin/seo'],
    tables: ['settings'],
  },
  {
    key: 'redirects', label: 'Redirections', icon: '↪️', group: 'diffusion', default: true,
    description: 'Table de redirections 301/302 appliquée avant tout routage, avec compteur de passages. Indispensable pour migrer un site existant sans perdre son référencement.',
    publicRoutes: [],
    adminRoutes: ['/admin/redirects'],
    api: ['/api/admin/redirects'],
    tables: ['redirects'],
  },
  {
    key: 'newsletter', label: 'Newsletter', icon: '📣', group: 'diffusion', default: true,
    description: 'Campagnes e-mail vers les contacts collectés (clients, comptes, répondants), avec historique d’envoi et compteurs.',
    publicRoutes: [],
    adminRoutes: ['/admin/newsletter'],
    api: ['/api/admin/newsletter'],
    tables: ['campaigns'],
  },

  // ── Commerce ──────────────────────────────────────────────────────────────
  {
    key: 'shop', label: 'Boutique en ligne', icon: '🛍️', group: 'commerce', default: false,
    description: 'Catalogue avec variantes et stock, panier de session, coupons, frais de port, commandes, paiement Stripe ou hors-ligne, factures PDF.',
    publicRoutes: ['/shop', '/products/$slug', '/cart', '/checkout', '/checkout/success'],
    adminRoutes: ['/admin/products', '/admin/orders', '/admin/coupons', '/admin/shipping'],
    api: ['/api/admin/products', '/api/admin/orders', '/api/cart', '/api/checkout', '/api/stripe'],
    tables: ['products', 'orders', 'order_items', 'coupons', 'shipping_methods'],
  },
  {
    key: 'quotes', label: 'Devis', icon: '📝', group: 'commerce', default: false,
    description: 'Modèles de demande de devis publics avec champs chiffrés et total calculé, suivi du cycle de vie (nouveau → gagné/perdu).',
    publicRoutes: ['/devis/$slug', '/devis/$slug/merci'],
    adminRoutes: ['/admin/quote-forms', '/admin/quote-submissions'],
    api: ['/api/admin/quote-forms', '/api/public/quote-forms'],
    tables: ['quote_forms', 'quote_submissions'],
  },

  // ── Relation ──────────────────────────────────────────────────────────────
  {
    key: 'accounts', label: 'Comptes clients', icon: '👤', group: 'relation', default: false,
    description: 'Inscription, connexion, espace personnel avec historique de commandes et coffre de fichiers privé (stocké hors des dossiers servis statiquement).',
    publicRoutes: ['/account', '/account/login', '/account/register', '/account/cloud'],
    adminRoutes: [],
    api: ['/api/customer'],
    tables: ['customers', 'user_files'],
  },
  {
    key: 'forms', label: 'Formulaires', icon: '🧾', group: 'relation', default: false,
    description: 'Constructeur de formulaires (10 types de champs), page publique dédiée, réponses consultables et métriques agrégées par champ.',
    publicRoutes: ['/f/$slug'],
    adminRoutes: ['/admin/forms', '/admin/forms/new', '/admin/forms/$id/edit', '/admin/forms/$id/results'],
    api: ['/api/admin/forms', '/api/public/forms'],
    tables: ['forms', 'form_submissions'],
  },

  // ── Communauté ────────────────────────────────────────────────────────────
  {
    key: 'events', label: 'Agenda', icon: '📅', group: 'communaute', default: false,
    description: 'Événements datés avec lieu, visuel et page de détail, listés sur /agenda et insérables en bloc de page.',
    publicRoutes: ['/agenda', '/agenda/$slug'],
    adminRoutes: ['/admin/events', '/admin/events/new', '/admin/events/$id/edit'],
    api: ['/api/admin/events', '/api/public/events'],
    tables: ['events'],
  },
  {
    key: 'planning', label: 'Planning', icon: '🗓️', group: 'communaute', default: false,
    description: 'Emplois du temps en grille jours × créneaux, cellules colorées et légende, publiables sur /planning ou intégrables dans une page.',
    publicRoutes: ['/planning'],
    adminRoutes: ['/admin/plannings', '/admin/plannings/new', '/admin/plannings/$id/edit'],
    api: ['/api/admin/plannings', '/api/public/plannings'],
    tables: ['plannings'],
  },
  {
    key: 'forum', label: 'Forum', icon: '💬', group: 'communaute', default: false,
    description: 'Catégories, sujets et réponses, épinglage et verrouillage, modération depuis l’admin. Reste accessible même quand le site est en mode privé.',
    publicRoutes: ['/forum', '/forum/c/$cat', '/forum/sujet/$slug'],
    adminRoutes: ['/admin/forum'],
    api: ['/api/admin/forum', '/api/public/forum'],
    tables: ['forum_categories', 'forum_topics', 'forum_replies'],
  },
  {
    key: 'comments', label: 'Commentaires', icon: '🗨️', group: 'communaute', default: true, requires: ['blog'],
    description: 'Commentaires sous les articles, en fil de discussion (3 niveaux), en attente de modération par défaut. Éteint automatiquement si le blog est éteint.',
    publicRoutes: [],
    adminRoutes: ['/admin/comments'],
    api: ['/api/admin/comments', '/api/public/comments'],
    tables: ['comments'],
  },

  // ── Exploitation ──────────────────────────────────────────────────────────
  {
    key: 'users', label: 'Équipe & rôles', icon: '👥', group: 'exploitation', default: false,
    description: 'Plusieurs comptes d’administration avec rôles (propriétaire, administrateur, éditeur, auteur, lecteur) et permissions appliquées côté serveur.',
    publicRoutes: [],
    adminRoutes: ['/admin/users'],
    api: ['/api/admin/users'],
    tables: ['admins'],
  },
  {
    key: 'audit', label: 'Journal d’audit', icon: '📋', group: 'exploitation', default: false,
    description: 'Enregistrement horodaté de toute écriture d’administration : qui, quoi, quand, depuis quelle adresse. Purge automatique au-delà de la rétention.',
    publicRoutes: [],
    adminRoutes: ['/admin/audit'],
    api: ['/api/admin/audit'],
    tables: ['audit_log'],
  },
];

export const FEATURE_KEYS: FeatureKey[] = FEATURES.map(f => f.key);
export const FEATURE_BY_KEY: Record<FeatureKey, FeatureDef> =
  Object.fromEntries(FEATURES.map(f => [f.key, f])) as Record<FeatureKey, FeatureDef>;

export type FeatureFlags = Record<FeatureKey, boolean>;
export interface FeatureItem extends FeatureDef { enabled: boolean; }

/**
 * Applique la clôture des dépendances : un module dont une dépendance est éteinte
 * est éteint, quelle que soit la valeur stockée. Évite les états morts (des
 * commentaires « activés » sur un blog éteint, par exemple).
 */
export function resolveFlags(raw: FeatureFlags): FeatureFlags {
  const out = { ...raw };
  // Boucle jusqu'à stabilité : une dépendance peut elle-même dépendre d'une autre.
  for (let pass = 0; pass < FEATURES.length; pass++) {
    let changed = false;
    for (const f of FEATURES) {
      if (!out[f.key] || !f.requires?.length) continue;
      if (f.requires.some(dep => !out[dep])) { out[f.key] = false; changed = true; }
    }
    if (!changed) break;
  }
  return out;
}

// ===== 3. Profils de projet =====

export type ProfileKey = 'minimal' | 'site' | 'cms' | 'boutique' | 'webapp';

export interface ProfileDef {
  key: ProfileKey;
  label: string;
  description: string;
  /** Modules activés par le profil ; tous les autres sont éteints. */
  modules: FeatureKey[];
  /** Réglages d'accès posés à l'initialisation (surchargables par le manifeste). */
  access?: { sitePrivate?: boolean; membersOnly?: boolean };
}

/** Presets prêts à l'emploi — le point de départ d'un nouveau projet. */
export const PROFILES: ProfileDef[] = [
  {
    key: 'minimal', label: 'Minimal', modules: ['seo', 'redirects', 'revisions'],
    description: 'Le noyau nu : pages, menus, médias, thème, recherche. Pour une page unique ou un site de quelques pages.',
  },
  {
    key: 'site', label: 'Site vitrine', modules: ['seo', 'redirects', 'revisions', 'forms', 'events', 'notes'],
    description: 'Vitrine classique : pages, formulaires de contact, agenda, référencement soigné. Le défaut si vous hésitez.',
  },
  {
    key: 'cms', label: 'CMS éditorial', modules: ['seo', 'redirects', 'revisions', 'blog', 'comments', 'newsletter', 'forms', 'events', 'notes', 'glossary', 'users', 'audit'],
    description: 'Publication régulière à plusieurs : blog, commentaires modérés, newsletter, rôles d’équipe et traçabilité.',
  },
  {
    key: 'boutique', label: 'Boutique', modules: ['seo', 'redirects', 'revisions', 'shop', 'accounts', 'quotes', 'blog', 'comments', 'newsletter', 'forms', 'users', 'audit'],
    description: 'Vente en ligne : catalogue, panier, commandes, comptes clients, devis, plus le blog pour le contenu de marque.',
  },
  {
    key: 'webapp', label: 'Application web privée', modules: ['accounts', 'forms', 'planning', 'notes', 'users', 'audit', 'revisions'],
    description: 'Outil interne ou espace client : accès réservé aux comptes, formulaires, plannings, aucune indexation.',
    access: { membersOnly: true },
  },
];

export const PROFILE_BY_KEY: Record<ProfileKey, ProfileDef> =
  Object.fromEntries(PROFILES.map(p => [p.key, p])) as Record<ProfileKey, ProfileDef>;

/** Traduit un profil en jeu complet de drapeaux (dépendances résolues). */
export function flagsForProfile(key: ProfileKey): FeatureFlags {
  const profile = PROFILE_BY_KEY[key] ?? PROFILE_BY_KEY.site;
  const on = new Set<FeatureKey>(profile.modules);
  const flags = Object.fromEntries(FEATURE_KEYS.map(k => [k, on.has(k)])) as FeatureFlags;
  return resolveFlags(flags);
}

/** Drapeaux par défaut hors profil (valeur `default` du catalogue). */
export function defaultFlags(): FeatureFlags {
  return resolveFlags(Object.fromEntries(FEATURES.map(f => [f.key, f.default])) as FeatureFlags);
}

// ===== Rôles & permissions =====

export type Role = 'owner' | 'admin' | 'editor' | 'author' | 'viewer';

export type Permission =
  | 'content.read'      // consulter le back-office
  | 'content.write'     // créer/modifier pages, articles, événements, plannings…
  | 'content.publish'   // publier ou dépublier
  | 'content.delete'    // supprimer du contenu
  | 'media.manage'      // téléverser et supprimer des médias
  | 'commerce.manage'   // produits, coupons, livraison, commandes, devis
  | 'community.moderate'// commentaires, forum
  | 'contacts.manage'   // clients, réponses de formulaires, newsletter
  | 'settings.manage'   // thème, modules, performance, e-mail, SEO, redirections
  | 'users.manage'      // comptes d'administration et rôles
  | 'system.manage';    // sauvegarde, restauration, purge de cache, audit

export const ROLES: Array<{ key: Role; label: string; description: string }> = [
  { key: 'owner', label: 'Propriétaire', description: 'Tous les droits, y compris la gestion des comptes et la restauration. Ne peut pas être rétrogradé s’il est le dernier propriétaire.' },
  { key: 'admin', label: 'Administrateur', description: 'Tous les droits sauf la suppression du dernier propriétaire.' },
  { key: 'editor', label: 'Éditeur', description: 'Contenu, médias, modération et contacts. Pas de réglages, ni de comptes, ni de système.' },
  { key: 'author', label: 'Auteur', description: 'Rédige et modifie du contenu, sans le publier ni le supprimer.' },
  { key: 'viewer', label: 'Lecteur', description: 'Consultation seule du back-office. Aucune écriture.' },
];

const ALL_PERMISSIONS: Permission[] = [
  'content.read', 'content.write', 'content.publish', 'content.delete', 'media.manage',
  'commerce.manage', 'community.moderate', 'contacts.manage', 'settings.manage', 'users.manage', 'system.manage',
];

export const ROLE_PERMISSIONS: Record<Role, Permission[]> = {
  owner: ALL_PERMISSIONS,
  admin: ALL_PERMISSIONS,
  editor: ['content.read', 'content.write', 'content.publish', 'content.delete', 'media.manage', 'community.moderate', 'contacts.manage'],
  author: ['content.read', 'content.write', 'media.manage'],
  viewer: ['content.read'],
};

/**
 * Le rôle porte-t-il la permission demandée ?
 *
 * Un rôle absent ou inconnu n'accorde RIEN — pas même les droits de lecture.
 * Un rôle supprimé du catalogue, ou une valeur corrompue en base, doit fermer
 * l'accès plutôt que de retomber silencieusement sur un rôle par défaut.
 */
export function can(role: Role | string | undefined, permission: Permission): boolean {
  if (!role) return false;
  const perms = ROLE_PERMISSIONS[role as Role];
  return !!perms && perms.includes(permission);
}

/** Rôle appliqué quand le module « users » est éteint : le compte unique peut tout. */
export const SOLO_ROLE: Role = 'owner';
