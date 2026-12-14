/*
 * @id     cmscore.db_client
 * @do     pool
 * @role   orchestration
 * @layer  infra
 * @human  base de données — module « client ».
 */
import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { hashPassword } from '../lib/password';
import { DATABASE_URL, PG_POOL_MAX, ADMIN_USER, ADMIN_PASSWORD } from '../env';
import * as schema from './schema';

// ─────────────────────────────────────────────────────────────────────────────
// Connexion PostgreSQL.
//
// Un pool unique pour tout le processus. `initDb()` cree le schema si besoin et
// doit etre attendu AVANT de servir la premiere requete (voir server/index.ts).
// ─────────────────────────────────────────────────────────────────────────────

// Les horodatages sont stockes en TEXTE : on demande a pg de ne rien convertir
// pour les types date/heure, afin qu'une eventuelle colonne native reste lisible
// telle quelle plutot que d'etre transformee en Date au fuseau du serveur.
pg.types.setTypeParser(1114, (v: string) => v); // timestamp
pg.types.setTypeParser(1184, (v: string) => v); // timestamptz
// bigint (count(*)) : renvoye en chaine par defaut, on veut un nombre exploitable.
pg.types.setTypeParser(20, (v: string) => Number(v));

export const pool = new pg.Pool({
  connectionString: DATABASE_URL,
  max: PG_POOL_MAX,
  // Une requete qui depasse 20 s est un bug, pas une attente legitime : on libere
  // la connexion plutot que de laisser le pool se vider.
  statement_timeout: 20_000,
  idle_timeout_millis: 30_000,
} as pg.PoolConfig);

// Une erreur sur une connexion inactive ne doit jamais tuer le processus.
pool.on('error', (err) => { console.error('[cms-core] erreur de connexion PostgreSQL :', err.message); });

export const db = drizzle(pool, { schema });
export { schema };

/** Raccourci pour le SQL brut (DDL, maintenance, export). */
export const sqlRaw = (text: string, params: unknown[] = []) => pool.query(text, params);

/**
 * Premiere ligne d'une requete, ou `undefined`.
 *
 * PostgreSQL renvoie toujours un tableau ; ce raccourci remplace le `.get()` de
 * better-sqlite3 et evite d'ecrire `(await q)[0]` a chaque lecture unitaire.
 * Pense a borner la requete avec `.limit(1)` quand la clause n'est pas unique.
 */
export const one = async <T>(query: PromiseLike<T[]>): Promise<T | undefined> => (await query)[0];

// Horodatage texte UTC — a utiliser partout ou l'on ecrit created_at/updated_at.
export const NOW_TEXT = "(now() AT TIME ZONE 'utc')::text";

const DDL = `
CREATE TABLE IF NOT EXISTS admins (
  id SERIAL PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'owner',
  active INTEGER NOT NULL DEFAULT 1,
  last_login_at TEXT NOT NULL DEFAULT '',
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS pages (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  content TEXT NOT NULL DEFAULT '',
  excerpt TEXT NOT NULL DEFAULT '',
  builder_json TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 1,
  publish_at TEXT NOT NULL DEFAULT '',
  deleted_at TEXT NOT NULL DEFAULT '',
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  seo_image TEXT NOT NULL DEFAULT '',
  seo_noindex INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT ${NOW_TEXT},
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL DEFAULT '',
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS sessions (
  sid TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  expires BIGINT NOT NULL
);
CREATE TABLE IF NOT EXISTS media (
  id SERIAL PRIMARY KEY,
  filename TEXT NOT NULL,
  original_name TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  alt TEXT NOT NULL DEFAULT '',
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS forms (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  fields_json TEXT NOT NULL DEFAULT '[]',
  success_message TEXT NOT NULL DEFAULT 'Merci, votre réponse a bien été enregistrée.',
  published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT ${NOW_TEXT},
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS form_submissions (
  id SERIAL PRIMARY KEY,
  form_id INTEGER NOT NULL,
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS posts (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  excerpt TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  builder_json TEXT NOT NULL DEFAULT '',
  cover_url TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  author TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 1,
  featured INTEGER NOT NULL DEFAULT 0,
  published_at TEXT NOT NULL DEFAULT '',
  publish_at TEXT NOT NULL DEFAULT '',
  deleted_at TEXT NOT NULL DEFAULT '',
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  seo_image TEXT NOT NULL DEFAULT '',
  seo_noindex INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT ${NOW_TEXT},
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS comments (
  id SERIAL PRIMARY KEY,
  post_id INTEGER NOT NULL,
  parent_id INTEGER NOT NULL DEFAULT 0,
  author TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS email_templates (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT '',
  body_html TEXT NOT NULL DEFAULT '',
  created_at TEXT DEFAULT ${NOW_TEXT},
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS campaigns (
  id SERIAL PRIMARY KEY,
  subject TEXT NOT NULL DEFAULT '',
  audience TEXT NOT NULL DEFAULT '',
  recipients INTEGER NOT NULL DEFAULT 0,
  sent INTEGER NOT NULL DEFAULT 0,
  skipped INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  location TEXT NOT NULL DEFAULT '',
  start_at TEXT NOT NULL DEFAULT '',
  end_at TEXT NOT NULL DEFAULT '',
  all_day INTEGER NOT NULL DEFAULT 0,
  url TEXT NOT NULL DEFAULT '',
  image_url TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT ${NOW_TEXT},
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS menu_items (
  id SERIAL PRIMARY KEY,
  label TEXT NOT NULL,
  url TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS products (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  short_description TEXT NOT NULL DEFAULT '',
  price_cents INTEGER NOT NULL DEFAULT 0,
  sale_price_cents INTEGER NOT NULL DEFAULT 0,
  compare_at_price_cents INTEGER NOT NULL DEFAULT 0,
  stock INTEGER NOT NULL DEFAULT 0,
  image_url TEXT NOT NULL DEFAULT '',
  sku TEXT NOT NULL DEFAULT '',
  category TEXT NOT NULL DEFAULT '',
  featured INTEGER NOT NULL DEFAULT 0,
  manage_stock INTEGER NOT NULL DEFAULT 1,
  published INTEGER NOT NULL DEFAULT 1,
  variants_json TEXT NOT NULL DEFAULT '[]',
  created_at TEXT DEFAULT ${NOW_TEXT},
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
-- Checkout Stripe en attente : copie serveur du panier payé, pour que le webhook
-- puisse créer la commande même si le visiteur ne revient jamais sur le site.
CREATE TABLE IF NOT EXISTS stripe_pending (
  session_id TEXT PRIMARY KEY,
  payload TEXT NOT NULL,
  created_at TEXT DEFAULT ${NOW_TEXT}
);

CREATE TABLE IF NOT EXISTS orders (
  id SERIAL PRIMARY KEY,
  order_number TEXT NOT NULL UNIQUE,
  customer_id INTEGER,
  customer_name TEXT NOT NULL DEFAULT '',
  customer_email TEXT NOT NULL DEFAULT '',
  customer_phone TEXT NOT NULL DEFAULT '',
  customer_company TEXT NOT NULL DEFAULT '',
  shipping_address TEXT NOT NULL DEFAULT '',
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  subtotal_cents INTEGER NOT NULL DEFAULT 0,
  discount_cents INTEGER NOT NULL DEFAULT 0,
  total_cents INTEGER NOT NULL DEFAULT 0,
  coupon_code TEXT NOT NULL DEFAULT '',
  coupon_label TEXT NOT NULL DEFAULT '',
  shipping_method_name TEXT NOT NULL DEFAULT '',
  shipping_price_cents INTEGER NOT NULL DEFAULT 0,
  tax_rate_bps INTEGER NOT NULL DEFAULT 2000,
  tax_cents INTEGER NOT NULL DEFAULT 0,
  payment_provider TEXT NOT NULL DEFAULT '',
  payment_status TEXT NOT NULL DEFAULT 'manual',
  stripe_session_id TEXT NOT NULL DEFAULT '',
  stripe_payment_intent_id TEXT NOT NULL DEFAULT '',
  invoice_number TEXT NOT NULL DEFAULT '',
  created_at TEXT DEFAULT ${NOW_TEXT},
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id INTEGER NOT NULL,
  product_id INTEGER,
  product_name TEXT NOT NULL DEFAULT '',
  product_slug TEXT NOT NULL DEFAULT '',
  sku TEXT NOT NULL DEFAULT '',
  quantity INTEGER NOT NULL DEFAULT 1,
  unit_price_cents INTEGER NOT NULL DEFAULT 0,
  line_total_cents INTEGER NOT NULL DEFAULT 0,
  variant_key TEXT NOT NULL DEFAULT '',
  variant_label TEXT NOT NULL DEFAULT '',
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS coupons (
  id SERIAL PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL DEFAULT '',
  discount_type TEXT NOT NULL DEFAULT 'percent',
  discount_value INTEGER NOT NULL DEFAULT 0,
  min_subtotal_cents INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT ${NOW_TEXT},
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS shipping_methods (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  price_cents INTEGER NOT NULL DEFAULT 0,
  free_from_cents INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT ${NOW_TEXT},
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS customers (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  phone TEXT NOT NULL DEFAULT '',
  company TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  created_at TEXT DEFAULT ${NOW_TEXT},
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS email_logs (
  id SERIAL PRIMARY KEY,
  recipient TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  event_type TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'queued',
  error_message TEXT NOT NULL DEFAULT '',
  payload_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS quote_forms (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  intro_html TEXT NOT NULL DEFAULT '',
  cta_label TEXT NOT NULL DEFAULT 'Envoyer ma demande',
  success_message TEXT NOT NULL DEFAULT 'Votre demande de devis a bien été envoyée.',
  recipient_email TEXT NOT NULL DEFAULT '',
  fields_json TEXT NOT NULL DEFAULT '[]',
  blocks_json TEXT NOT NULL DEFAULT '[]',
  published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT ${NOW_TEXT},
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS quote_submissions (
  id SERIAL PRIMARY KEY,
  quote_form_id INTEGER NOT NULL,
  customer_name TEXT NOT NULL DEFAULT '',
  customer_email TEXT NOT NULL DEFAULT '',
  customer_company TEXT NOT NULL DEFAULT '',
  payload_json TEXT NOT NULL,
  notes TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'new',
  computed_total_cents INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS plannings (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  section TEXT NOT NULL DEFAULT '',
  period TEXT NOT NULL DEFAULT '',
  columns INTEGER NOT NULL DEFAULT 4,
  legend_json TEXT NOT NULL DEFAULT '[]',
  rows_json TEXT NOT NULL DEFAULT '[]',
  published INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT ${NOW_TEXT},
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS forum_categories (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS forum_topics (
  id SERIAL PRIMARY KEY,
  category_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  author TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0,
  locked INTEGER NOT NULL DEFAULT 0,
  reply_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT ${NOW_TEXT},
  last_activity_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS forum_replies (
  id SERIAL PRIMARY KEY,
  topic_id INTEGER NOT NULL,
  author TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS user_files (
  id SERIAL PRIMARY KEY,
  customer_id INTEGER NOT NULL,
  original_name TEXT NOT NULL DEFAULT '',
  stored_name TEXT NOT NULL,
  mime TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS note_folders (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS notes (
  id SERIAL PRIMARY KEY,
  folder_id INTEGER NOT NULL DEFAULT 0,
  title TEXT NOT NULL DEFAULT '',
  content TEXT NOT NULL DEFAULT '',
  color TEXT NOT NULL DEFAULT '',
  pinned INTEGER NOT NULL DEFAULT 0,
  archived INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT ${NOW_TEXT},
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS redirects (
  id SERIAL PRIMARY KEY,
  source TEXT NOT NULL UNIQUE,
  target TEXT NOT NULL,
  status INTEGER NOT NULL DEFAULT 301,
  enabled INTEGER NOT NULL DEFAULT 1,
  hits INTEGER NOT NULL DEFAULT 0,
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS revisions (
  id SERIAL PRIMARY KEY,
  entity_type TEXT NOT NULL,
  entity_id INTEGER NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  payload_json TEXT NOT NULL DEFAULT '{}',
  author TEXT NOT NULL DEFAULT '',
  note TEXT NOT NULL DEFAULT '',
  size INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS audit_log (
  id SERIAL PRIMARY KEY,
  actor TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  entity TEXT NOT NULL DEFAULT '',
  entity_id TEXT NOT NULL DEFAULT '',
  status INTEGER NOT NULL DEFAULT 0,
  ip TEXT NOT NULL DEFAULT '',
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS vendors (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  bio TEXT NOT NULL DEFAULT '',
  logo_url TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  commission_rate INTEGER NOT NULL DEFAULT 15,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS content_types (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  icon TEXT NOT NULL DEFAULT '',
  fields TEXT NOT NULL DEFAULT '[]',
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS content_entries (
  id SERIAL PRIMARY KEY,
  type_id INTEGER NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  slug TEXT NOT NULL DEFAULT '',
  data TEXT NOT NULL DEFAULT '{}',
  published INTEGER NOT NULL DEFAULT 1,
  created_at TEXT DEFAULT ${NOW_TEXT},
  updated_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS releases (
  id SERIAL PRIMARY KEY,
  version TEXT NOT NULL DEFAULT '',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  published INTEGER NOT NULL DEFAULT 1,
  released_at TEXT DEFAULT ${NOW_TEXT},
  created_at TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS dead_links (
  id SERIAL PRIMARY KEY,
  path TEXT NOT NULL UNIQUE,
  referer TEXT NOT NULL DEFAULT '',
  hits INTEGER NOT NULL DEFAULT 1,
  first_seen TEXT DEFAULT ${NOW_TEXT},
  last_seen TEXT DEFAULT ${NOW_TEXT}
);
CREATE TABLE IF NOT EXISTS wishlist (
  id SERIAL PRIMARY KEY,
  customer_id INTEGER NOT NULL,
  product_id INTEGER NOT NULL,
  created_at TEXT DEFAULT ${NOW_TEXT},
  UNIQUE (customer_id, product_id)
);

`;

const INDEXES = `
CREATE INDEX IF NOT EXISTS idx_order_items_order_id ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_orders_customer_id ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_orders_stripe_session ON orders(stripe_session_id) WHERE stripe_session_id <> '';
CREATE INDEX IF NOT EXISTS idx_quote_submissions_form_id ON quote_submissions(quote_form_id);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category);
CREATE INDEX IF NOT EXISTS idx_products_published ON products(published);
CREATE INDEX IF NOT EXISTS idx_menu_items_sort ON menu_items(sort_order);
CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires);
CREATE INDEX IF NOT EXISTS idx_form_submissions_form_id ON form_submissions(form_id);
CREATE INDEX IF NOT EXISTS idx_events_start ON events(start_at);
CREATE INDEX IF NOT EXISTS idx_posts_published_at ON posts(published_at);
CREATE INDEX IF NOT EXISTS idx_comments_post_id ON comments(post_id);
CREATE INDEX IF NOT EXISTS idx_notes_archived ON notes(archived);
CREATE INDEX IF NOT EXISTS idx_notes_folder ON notes(folder_id);
CREATE INDEX IF NOT EXISTS idx_notes_updated ON notes(updated_at);
CREATE INDEX IF NOT EXISTS idx_plannings_sort ON plannings(sort_order);
CREATE INDEX IF NOT EXISTS idx_forum_topics_category ON forum_topics(category_id);
CREATE INDEX IF NOT EXISTS idx_forum_topics_activity ON forum_topics(last_activity_at);
CREATE INDEX IF NOT EXISTS idx_forum_replies_topic ON forum_replies(topic_id);
CREATE INDEX IF NOT EXISTS idx_user_files_customer ON user_files(customer_id);
CREATE INDEX IF NOT EXISTS idx_redirects_enabled ON redirects(enabled);
CREATE INDEX IF NOT EXISTS idx_revisions_entity ON revisions(entity_type, entity_id, id);
CREATE INDEX IF NOT EXISTS idx_pages_deleted ON pages(deleted_at);
CREATE INDEX IF NOT EXISTS idx_posts_deleted ON posts(deleted_at);
CREATE INDEX IF NOT EXISTS idx_comments_parent ON comments(parent_id);

-- Recherche plein texte : index trigramme sur les colonnes interrogees par ILIKE.
-- Cree seulement si l'extension pg_trgm est disponible (voir ensureExtensions).
`;

/** Colonnes ajoutees apres coup : ALTER idempotent, sans migration a jouer a la main. */
const COLUMN_PATCHES: Array<[table: string, column: string, ddl: string]> = [
  ['quote_submissions', 'computed_total_cents', 'INTEGER NOT NULL DEFAULT 0'],
  ['posts', 'featured', 'INTEGER NOT NULL DEFAULT 0'],
  ['admins', 'display_name', "TEXT NOT NULL DEFAULT ''"],
  ['admins', 'email', "TEXT NOT NULL DEFAULT ''"],
  ['admins', 'role', "TEXT NOT NULL DEFAULT 'owner'"],
  ['admins', 'active', 'INTEGER NOT NULL DEFAULT 1'],
  ['admins', 'last_login_at', "TEXT NOT NULL DEFAULT ''"],
  ['admins', 'totp_secret', "TEXT NOT NULL DEFAULT ''"],
  ['admins', 'totp_enabled', 'INTEGER NOT NULL DEFAULT 0'],
  ['admins', 'totp_backup_codes', "TEXT NOT NULL DEFAULT ''"],
  // Anti-rejeu TOTP : dernier pas de 30 s accepté pour le compte (un code ne sert qu'une fois).
  ['admins', 'totp_dernier_pas', 'BIGINT NOT NULL DEFAULT 0'],
  ['media', 'gated', 'INTEGER NOT NULL DEFAULT 0'],
  ['products', 'vendor_id', 'INTEGER NOT NULL DEFAULT 0'],
  ['media', 'folder', "TEXT NOT NULL DEFAULT ''"],
  ['media', 'tags', "TEXT NOT NULL DEFAULT ''"],
  ['pages', 'workflow_status', "TEXT NOT NULL DEFAULT ''"],
  ['posts', 'workflow_status', "TEXT NOT NULL DEFAULT ''"],
  // Publication programmee, corbeille et referencement par contenu.
  // Les valeurs par defaut ('' et 0) donnent exactement le comportement anterieur :
  // une base existante se met a niveau sans changer de comportement.
  ['pages', 'publish_at', "TEXT NOT NULL DEFAULT ''"],
  ['pages', 'deleted_at', "TEXT NOT NULL DEFAULT ''"],
  ['pages', 'seo_title', "TEXT NOT NULL DEFAULT ''"],
  ['pages', 'seo_description', "TEXT NOT NULL DEFAULT ''"],
  ['pages', 'seo_image', "TEXT NOT NULL DEFAULT ''"],
  ['pages', 'seo_noindex', 'INTEGER NOT NULL DEFAULT 0'],
  ['posts', 'publish_at', "TEXT NOT NULL DEFAULT ''"],
  ['posts', 'deleted_at', "TEXT NOT NULL DEFAULT ''"],
  ['posts', 'seo_title', "TEXT NOT NULL DEFAULT ''"],
  ['posts', 'seo_description', "TEXT NOT NULL DEFAULT ''"],
  ['posts', 'seo_image', "TEXT NOT NULL DEFAULT ''"],
  ['posts', 'seo_noindex', 'INTEGER NOT NULL DEFAULT 0'],
  ['media', 'alt', "TEXT NOT NULL DEFAULT ''"],
  ['comments', 'parent_id', 'INTEGER NOT NULL DEFAULT 0'],
];

/**
 * Cree le schema, applique les correctifs de colonnes, pose les index et garantit
 * qu'un compte proprietaire existe. Idempotent : appelable a chaque demarrage.
 */
export async function initDb(): Promise<void> {
  await pool.query(DDL);

  // ALTER ... ADD COLUMN IF NOT EXISTS est supporte depuis PostgreSQL 9.6.
  for (const [table, column, ddl] of COLUMN_PATCHES) {
    await pool.query(`ALTER TABLE ${table} ADD COLUMN IF NOT EXISTS ${column} ${ddl}`);
  }

  await pool.query(INDEXES);
  // Unicité d'une session Stripe par commande (double finalisation concurrente).
  // À part : une base qui porte déjà des doublons ne doit pas empêcher le démarrage.
  try {
    await pool.query("CREATE UNIQUE INDEX IF NOT EXISTS uq_orders_stripe_session ON orders(stripe_session_id) WHERE stripe_session_id <> ''");
  } catch (err) {
    console.warn(`[cms-core] index unique Stripe non posé (${(err as Error).message}) — doublons à résorber dans orders.`);
  }
  await ensureTrigramIndexes();

  // Premier compte : proprietaire du site. Les suivants se creent depuis /admin/users.
  const { rows } = await pool.query<{ count: number }>('SELECT COUNT(*)::int AS count FROM admins');
  if (!rows[0].count) {
    await pool.query(
      "INSERT INTO admins (username, password_hash, display_name, role) VALUES ($1, $2, $3, 'owner')",
      [ADMIN_USER, hashPassword(ADMIN_PASSWORD), ADMIN_USER],
    );
  }

  // Garde-fou : une base ne doit jamais se retrouver sans proprietaire actif,
  // sinon plus personne ne peut gerer les comptes.
  await pool.query(`
    UPDATE admins SET role = 'owner', active = 1
     WHERE id = (SELECT MIN(id) FROM admins)
       AND NOT EXISTS (SELECT 1 FROM admins WHERE role = 'owner' AND active = 1)
  `);
}

/**
 * Index trigramme pour la recherche plein texte (ILIKE '%terme%').
 * L'extension demande des droits superutilisateur : si elle n'est pas disponible,
 * la recherche fonctionne quand meme, simplement sans index dedie.
 */
async function ensureTrigramIndexes(): Promise<void> {
  try {
    await pool.query('CREATE EXTENSION IF NOT EXISTS pg_trgm');
    await pool.query(`
      CREATE INDEX IF NOT EXISTS idx_pages_title_trgm ON pages USING gin (title gin_trgm_ops);
      CREATE INDEX IF NOT EXISTS idx_pages_content_trgm ON pages USING gin (content gin_trgm_ops);
      CREATE INDEX IF NOT EXISTS idx_posts_title_trgm ON posts USING gin (title gin_trgm_ops);
      CREATE INDEX IF NOT EXISTS idx_products_name_trgm ON products USING gin (name gin_trgm_ops);
    `);
  } catch (err) {
    console.warn(`[cms-core] extension pg_trgm indisponible (${(err as Error).message}) — recherche sans index trigramme.`);
  }
}

/** Ferme proprement le pool (arret du serveur, fin de script). */
export async function closeDb(): Promise<void> {
  await pool.end();
}
