/*
 * @id     cmscore.db_schema
 * @do     admins
 * @role   orchestration
 * @layer  infra
 * @human  base de données — module « schema ».
 */
// Schema PostgreSQL du socle CMS-MASTER.
//
// Conventions heritees du CMS et conservees volontairement :
//  - les drapeaux (published, active, featured...) sont des entiers 0/1, pas des
//    booleens : le contrat partage avec le client (shared/types.ts) reste inchange ;
//  - les horodatages sont du TEXTE au format « YYYY-MM-DD HH:MM:SS(.ffffff) » en UTC,
//    ce qui evite toute ambiguite de fuseau entre le serveur, l'API et le navigateur.
//
// Toute table declaree ici doit aussi exister dans le DDL de db/client.ts, qui la cree
// au demarrage (CREATE TABLE IF NOT EXISTS) : ce fichier decrit, client.ts materialise.

import { sql } from 'drizzle-orm';
import { pgTable, integer, serial, text, bigint } from 'drizzle-orm/pg-core';

export const admins = pgTable('admins', {
  id: serial('id').primaryKey(),
  username: text('username').notNull().unique(),
  password_hash: text('password_hash').notNull(),
  // Module « users » : plusieurs comptes d'administration avec rôles.
  display_name: text('display_name').notNull().default(''),
  email: text('email').notNull().default(''),
  role: text('role').notNull().default('owner'),
  active: integer('active').notNull().default(1),
  last_login_at: text('last_login_at').notNull().default(''),
  totp_secret: text('totp_secret').notNull().default(''),
  totp_enabled: integer('totp_enabled').notNull().default(0),
  totp_backup_codes: text('totp_backup_codes').notNull().default(''),
  totp_dernier_pas: bigint('totp_dernier_pas', { mode: 'number' }).notNull().default(0),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

/** Module « redirects » : redirections 301/302 appliquées avant tout routage. */
export const redirects = pgTable('redirects', {
  id: serial('id').primaryKey(),
  source: text('source').notNull().unique(),
  target: text('target').notNull(),
  status: integer('status').notNull().default(301),
  enabled: integer('enabled').notNull().default(1),
  hits: integer('hits').notNull().default(0),
  note: text('note').notNull().default(''),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

/** Module « revisions » : instantané du contenu avant chaque écrasement. */
export const revisions = pgTable('revisions', {
  id: serial('id').primaryKey(),
  entity_type: text('entity_type').notNull(),
  entity_id: integer('entity_id').notNull(),
  title: text('title').notNull().default(''),
  payload_json: text('payload_json').notNull().default('{}'),
  author: text('author').notNull().default(''),
  note: text('note').notNull().default(''),
  size: integer('size').notNull().default(0),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

/** Module « audit » : trace de toute écriture d'administration. */
export const audit_log = pgTable('audit_log', {
  id: serial('id').primaryKey(),
  actor: text('actor').notNull().default(''),
  role: text('role').notNull().default(''),
  action: text('action').notNull().default(''),
  entity: text('entity').notNull().default(''),
  entity_id: text('entity_id').notNull().default(''),
  status: integer('status').notNull().default(0),
  ip: text('ip').notNull().default(''),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const pages = pgTable('pages', {
  workflow_status: text('workflow_status').notNull().default(''),
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  content: text('content').notNull().default(''),
  excerpt: text('excerpt').notNull().default(''),
  builder_json: text('builder_json').notNull().default(''),
  published: integer('published').notNull().default(1),
  // Publication programmee : vide = immediat, sinon horodatage UTC a partir duquel
  // la page devient publique. Filtre a la LECTURE, donc sans tache periodique.
  publish_at: text('publish_at').notNull().default(''),
  // Corbeille : vide = actif, sinon horodatage de mise a la corbeille.
  deleted_at: text('deleted_at').notNull().default(''),
  // Referencement propre a la page (prioritaire sur les valeurs de repli globales).
  seo_title: text('seo_title').notNull().default(''),
  seo_description: text('seo_description').notNull().default(''),
  seo_image: text('seo_image').notNull().default(''),
  seo_noindex: integer('seo_noindex').notNull().default(0),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const settings = pgTable('settings', {
  key: text('key').primaryKey(),
  value: text('value').notNull().default(''),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const media = pgTable('media', {
  id: serial('id').primaryKey(),
  filename: text('filename').notNull(),
  original_name: text('original_name').notNull().default(''),
  url: text('url').notNull(),
  mime: text('mime').notNull().default(''),
  size: integer('size').notNull().default(0),
  // Texte alternatif : accessibilite et referencement des images.
  alt: text('alt').notNull().default(''),
  gated: integer('gated').notNull().default(0),
  folder: text('folder').notNull().default(''),
  tags: text('tags').notNull().default(''),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const menu_items = pgTable('menu_items', {
  id: serial('id').primaryKey(),
  label: text('label').notNull(),
  url: text('url').notNull(),
  sort_order: integer('sort_order').notNull().default(0),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const products = pgTable('products', {
  id: serial('id').primaryKey(),
  vendor_id: integer('vendor_id').notNull().default(0),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  short_description: text('short_description').notNull().default(''),
  price_cents: integer('price_cents').notNull().default(0),
  sale_price_cents: integer('sale_price_cents').notNull().default(0),
  compare_at_price_cents: integer('compare_at_price_cents').notNull().default(0),
  stock: integer('stock').notNull().default(0),
  image_url: text('image_url').notNull().default(''),
  sku: text('sku').notNull().default(''),
  category: text('category').notNull().default(''),
  featured: integer('featured').notNull().default(0),
  manage_stock: integer('manage_stock').notNull().default(1),
  published: integer('published').notNull().default(1),
  variants_json: text('variants_json').notNull().default('[]'),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const orders = pgTable('orders', {
  id: serial('id').primaryKey(),
  order_number: text('order_number').notNull().unique(),
  customer_id: integer('customer_id'),
  customer_name: text('customer_name').notNull().default(''),
  customer_email: text('customer_email').notNull().default(''),
  customer_phone: text('customer_phone').notNull().default(''),
  customer_company: text('customer_company').notNull().default(''),
  shipping_address: text('shipping_address').notNull().default(''),
  notes: text('notes').notNull().default(''),
  status: text('status').notNull().default('pending'),
  subtotal_cents: integer('subtotal_cents').notNull().default(0),
  discount_cents: integer('discount_cents').notNull().default(0),
  total_cents: integer('total_cents').notNull().default(0),
  coupon_code: text('coupon_code').notNull().default(''),
  coupon_label: text('coupon_label').notNull().default(''),
  shipping_method_name: text('shipping_method_name').notNull().default(''),
  shipping_price_cents: integer('shipping_price_cents').notNull().default(0),
  tax_rate_bps: integer('tax_rate_bps').notNull().default(2000),
  tax_cents: integer('tax_cents').notNull().default(0),
  payment_provider: text('payment_provider').notNull().default(''),
  payment_status: text('payment_status').notNull().default('manual'),
  stripe_session_id: text('stripe_session_id').notNull().default(''),
  stripe_payment_intent_id: text('stripe_payment_intent_id').notNull().default(''),
  invoice_number: text('invoice_number').notNull().default(''),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const order_items = pgTable('order_items', {
  id: serial('id').primaryKey(),
  order_id: integer('order_id').notNull(),
  product_id: integer('product_id'),
  product_name: text('product_name').notNull().default(''),
  product_slug: text('product_slug').notNull().default(''),
  sku: text('sku').notNull().default(''),
  quantity: integer('quantity').notNull().default(1),
  unit_price_cents: integer('unit_price_cents').notNull().default(0),
  line_total_cents: integer('line_total_cents').notNull().default(0),
  variant_key: text('variant_key').notNull().default(''),
  variant_label: text('variant_label').notNull().default(''),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const coupons = pgTable('coupons', {
  id: serial('id').primaryKey(),
  code: text('code').notNull().unique(),
  label: text('label').notNull().default(''),
  discount_type: text('discount_type').notNull().default('percent'),
  discount_value: integer('discount_value').notNull().default(0),
  min_subtotal_cents: integer('min_subtotal_cents').notNull().default(0),
  active: integer('active').notNull().default(1),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const shipping_methods = pgTable('shipping_methods', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull().default(''),
  price_cents: integer('price_cents').notNull().default(0),
  free_from_cents: integer('free_from_cents').notNull().default(0),
  active: integer('active').notNull().default(1),
  sort_order: integer('sort_order').notNull().default(0),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const vendors = pgTable('vendors', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  bio: text('bio').notNull().default(''),
  logo_url: text('logo_url').notNull().default(''),
  email: text('email').notNull().default(''),
  commission_rate: integer('commission_rate').notNull().default(15),
  active: integer('active').notNull().default(1),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const content_types = pgTable('content_types', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  icon: text('icon').notNull().default(''),
  fields: text('fields').notNull().default('[]'),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const content_entries = pgTable('content_entries', {
  id: serial('id').primaryKey(),
  type_id: integer('type_id').notNull(),
  title: text('title').notNull().default(''),
  slug: text('slug').notNull().default(''),
  data: text('data').notNull().default('{}'),
  published: integer('published').notNull().default(1),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const releases = pgTable('releases', {
  id: serial('id').primaryKey(),
  version: text('version').notNull().default(''),
  title: text('title').notNull(),
  body: text('body').notNull().default(''),
  published: integer('published').notNull().default(1),
  released_at: text('released_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const dead_links = pgTable('dead_links', {
  id: serial('id').primaryKey(),
  path: text('path').notNull().unique(),
  referer: text('referer').notNull().default(''),
  hits: integer('hits').notNull().default(1),
  first_seen: text('first_seen').default(sql`(now() AT TIME ZONE 'utc')::text`),
  last_seen: text('last_seen').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const wishlist = pgTable('wishlist', {
  id: serial('id').primaryKey(),
  customer_id: integer('customer_id').notNull(),
  product_id: integer('product_id').notNull(),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const customers = pgTable('customers', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().default(''),
  email: text('email').notNull().unique(),
  password_hash: text('password_hash').notNull(),
  phone: text('phone').notNull().default(''),
  company: text('company').notNull().default(''),
  address: text('address').notNull().default(''),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const email_logs = pgTable('email_logs', {
  id: serial('id').primaryKey(),
  recipient: text('recipient').notNull().default(''),
  subject: text('subject').notNull().default(''),
  event_type: text('event_type').notNull().default(''),
  status: text('status').notNull().default('queued'),
  error_message: text('error_message').notNull().default(''),
  payload_json: text('payload_json').notNull().default('{}'),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const quote_forms = pgTable('quote_forms', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  intro_html: text('intro_html').notNull().default(''),
  cta_label: text('cta_label').notNull().default('Envoyer ma demande'),
  success_message: text('success_message').notNull().default('Votre demande de devis a bien été envoyée.'),
  recipient_email: text('recipient_email').notNull().default(''),
  fields_json: text('fields_json').notNull().default('[]'),
  blocks_json: text('blocks_json').notNull().default('[]'),
  published: integer('published').notNull().default(1),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const quote_submissions = pgTable('quote_submissions', {
  id: serial('id').primaryKey(),
  quote_form_id: integer('quote_form_id').notNull(),
  customer_name: text('customer_name').notNull().default(''),
  customer_email: text('customer_email').notNull().default(''),
  customer_company: text('customer_company').notNull().default(''),
  payload_json: text('payload_json').notNull(),
  notes: text('notes').notNull().default(''),
  status: text('status').notNull().default('new'),
  computed_total_cents: integer('computed_total_cents').notNull().default(0),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const forms = pgTable('forms', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  fields_json: text('fields_json').notNull().default('[]'),
  success_message: text('success_message').notNull().default('Merci, votre réponse a bien été enregistrée.'),
  published: integer('published').notNull().default(1),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const form_submissions = pgTable('form_submissions', {
  id: serial('id').primaryKey(),
  form_id: integer('form_id').notNull(),
  payload_json: text('payload_json').notNull().default('{}'),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const posts = pgTable('posts', {
  workflow_status: text('workflow_status').notNull().default(''),
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  excerpt: text('excerpt').notNull().default(''),
  content: text('content').notNull().default(''),
  builder_json: text('builder_json').notNull().default(''),
  cover_url: text('cover_url').notNull().default(''),
  category: text('category').notNull().default(''),
  author: text('author').notNull().default(''),
  published: integer('published').notNull().default(1),
  featured: integer('featured').notNull().default(0),
  // Date d'affichage de l'article (distincte de publish_at, qui gouverne la mise en ligne).
  published_at: text('published_at').notNull().default(''),
  publish_at: text('publish_at').notNull().default(''),
  deleted_at: text('deleted_at').notNull().default(''),
  seo_title: text('seo_title').notNull().default(''),
  seo_description: text('seo_description').notNull().default(''),
  seo_image: text('seo_image').notNull().default(''),
  seo_noindex: integer('seo_noindex').notNull().default(0),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const comments = pgTable('comments', {
  id: serial('id').primaryKey(),
  post_id: integer('post_id').notNull(),
  // Fil de discussion : 0 = commentaire racine, sinon identifiant du parent.
  parent_id: integer('parent_id').notNull().default(0),
  author: text('author').notNull().default(''),
  email: text('email').notNull().default(''),
  body: text('body').notNull().default(''),
  status: text('status').notNull().default('pending'),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const email_templates = pgTable('email_templates', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  subject: text('subject').notNull().default(''),
  body_html: text('body_html').notNull().default(''),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const campaigns = pgTable('campaigns', {
  id: serial('id').primaryKey(),
  subject: text('subject').notNull().default(''),
  audience: text('audience').notNull().default(''),
  recipients: integer('recipients').notNull().default(0),
  sent: integer('sent').notNull().default(0),
  skipped: integer('skipped').notNull().default(0),
  failed: integer('failed').notNull().default(0),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const events = pgTable('events', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  location: text('location').notNull().default(''),
  start_at: text('start_at').notNull().default(''),
  end_at: text('end_at').notNull().default(''),
  all_day: integer('all_day').notNull().default(0),
  url: text('url').notNull().default(''),
  image_url: text('image_url').notNull().default(''),
  published: integer('published').notNull().default(1),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const note_folders = pgTable('note_folders', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  sort_order: integer('sort_order').notNull().default(0),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const notes = pgTable('notes', {
  id: serial('id').primaryKey(),
  folder_id: integer('folder_id').notNull().default(0), // 0 = aucun dossier
  title: text('title').notNull().default(''),
  content: text('content').notNull().default(''),       // HTML riche
  color: text('color').notNull().default(''),
  pinned: integer('pinned').notNull().default(0),
  archived: integer('archived').notNull().default(0),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const plannings = pgTable('plannings', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  section: text('section').notNull().default(''),
  period: text('period').notNull().default(''),
  columns: integer('columns').notNull().default(4),
  legend_json: text('legend_json').notNull().default('[]'),
  rows_json: text('rows_json').notNull().default('[]'),
  published: integer('published').notNull().default(1),
  sort_order: integer('sort_order').notNull().default(0),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  updated_at: text('updated_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const forum_categories = pgTable('forum_categories', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  slug: text('slug').notNull().unique(),
  description: text('description').notNull().default(''),
  sort_order: integer('sort_order').notNull().default(0),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const forum_topics = pgTable('forum_topics', {
  id: serial('id').primaryKey(),
  category_id: integer('category_id').notNull(),
  title: text('title').notNull(),
  slug: text('slug').notNull().unique(),
  author: text('author').notNull().default(''),
  body: text('body').notNull().default(''),
  pinned: integer('pinned').notNull().default(0),
  locked: integer('locked').notNull().default(0),
  reply_count: integer('reply_count').notNull().default(0),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
  last_activity_at: text('last_activity_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const forum_replies = pgTable('forum_replies', {
  id: serial('id').primaryKey(),
  topic_id: integer('topic_id').notNull(),
  author: text('author').notNull().default(''),
  body: text('body').notNull().default(''),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export const user_files = pgTable('user_files', {
  id: serial('id').primaryKey(),
  customer_id: integer('customer_id').notNull(),
  original_name: text('original_name').notNull().default(''),
  stored_name: text('stored_name').notNull(),
  mime: text('mime').notNull().default(''),
  size: integer('size').notNull().default(0),
  created_at: text('created_at').default(sql`(now() AT TIME ZONE 'utc')::text`),
});

export type Planning = typeof plannings.$inferSelect;
export type UserFile = typeof user_files.$inferSelect;
export type ForumCategoryRow = typeof forum_categories.$inferSelect;
export type ForumTopicRow = typeof forum_topics.$inferSelect;
export type ForumReplyRow = typeof forum_replies.$inferSelect;
export type Form = typeof forms.$inferSelect;
export type FormSubmission = typeof form_submissions.$inferSelect;
export type Event = typeof events.$inferSelect;
export type Post = typeof posts.$inferSelect;
export type Comment = typeof comments.$inferSelect;
export type EmailTemplate = typeof email_templates.$inferSelect;
export type Campaign = typeof campaigns.$inferSelect;
export type Page = typeof pages.$inferSelect;
export type Product = typeof products.$inferSelect;
export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof order_items.$inferSelect;
export type Coupon = typeof coupons.$inferSelect;
export type ShippingMethod = typeof shipping_methods.$inferSelect;
export type MenuItem = typeof menu_items.$inferSelect;
export type QuoteForm = typeof quote_forms.$inferSelect;
export type QuoteSubmission = typeof quote_submissions.$inferSelect;
export type Customer = typeof customers.$inferSelect;
export type Admin = typeof admins.$inferSelect;
export type Setting = typeof settings.$inferSelect;
export type Media = typeof media.$inferSelect;
export type Note = typeof notes.$inferSelect;
export type NoteFolder = typeof note_folders.$inferSelect;
