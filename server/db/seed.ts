/*
 * @id     cmscore.db_seed
 * @do     fournir_seed
 * @role   orchestration
 * @layer  infra
 * @human  base de données — module « seed ».
 */
import { sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { db, initDb, closeDb, one } from './client';
import { pages, menu_items, products, coupons, shipping_methods, quote_forms } from './schema';
import { applyManifest } from '../lib/manifest';
import { primeSettings } from '../routes/settings';
import { DB_NAME } from '../env';

// ─────────────────────────────────────────────────────────────────────────────
// Contenu de demarrage NEUTRE.
//
// Chaque bloc ne s'execute que si la table correspondante est vide : rejouer
// `npm run seed` sur une base alimentee ne detruit donc jamais rien.
// Le contenu est volontairement generique — un projet derive le remplace.
// ─────────────────────────────────────────────────────────────────────────────

/** Nombre de lignes d'une table, via une agregation castee en int. */
async function count(table: PgTable): Promise<number> {
  const row = await one(db.select({ c: sql<number>`COUNT(*)::int` }).from(table));
  return Number(row?.c ?? 0);
}

async function seed(): Promise<void> {
  await initDb();
  await primeSettings();

  // Le manifeste pose le profil et les modules avant tout contenu.
  const applied = await applyManifest();
  if (applied) console.log(`[seed] manifeste applique — profil « ${applied.profile} »`);
  await primeSettings();

  if (!await count(pages)) {
    await db.insert(pages).values([
      {
        title: 'Accueil', slug: 'accueil',
        excerpt: 'Bienvenue sur votre nouveau site.',
        content: '<h2>Bienvenue</h2><p>Cette page est modifiable depuis l’administration, en texte riche ou en blocs.</p>',
        published: 1,
      },
      {
        title: 'À propos', slug: 'a-propos',
        excerpt: 'Présentez votre activité.',
        content: '<h2>À propos</h2><p>Décrivez ici votre organisation.</p>',
        published: 1,
      },
      {
        title: 'Contact', slug: 'contact',
        excerpt: 'Comment vous joindre.',
        content: '<h2>Contact</h2><p>Ajoutez vos coordonnées, ou insérez un formulaire depuis le page builder.</p>',
        published: 1,
      },
    ]);
    console.log('[seed] 3 pages creees');
  }

  if (!await count(menu_items)) {
    // Menu minimal : uniquement des pages du noyau. Les entrees liees a un module
    // (boutique, blog, agenda...) se creent depuis /admin/menus une fois le module actif.
    await db.insert(menu_items).values([
      { label: 'Accueil', url: '/', sort_order: 1 },
      { label: 'À propos', url: '/a-propos', sort_order: 2 },
      { label: 'Contact', url: '/contact', sort_order: 3 },
    ]);
    console.log('[seed] menu cree');
  }

  if (!await count(products)) {
    await db.insert(products).values({
      name: 'Produit de démonstration',
      slug: 'produit-demo',
      description: 'Exemple de fiche produit pour démarrer la boutique.',
      short_description: 'Fiche d’exemple, à supprimer.',
      price_cents: 2990,
      stock: 15,
      published: 1,
    });
  }

  if (!await count(coupons)) {
    await db.insert(coupons).values([
      { code: 'BIENVENUE10', label: 'Bienvenue 10%', discount_type: 'percent', discount_value: 10, min_subtotal_cents: 0, active: 1 },
      { code: 'REMISE5', label: 'Remise fixe 5 €', discount_type: 'fixed', discount_value: 500, min_subtotal_cents: 2500, active: 1 },
    ]);
  }

  if (!await count(shipping_methods)) {
    await db.insert(shipping_methods).values([
      { name: 'Standard', description: 'Livraison 3 à 5 jours', price_cents: 590, free_from_cents: 8000, active: 1, sort_order: 1 },
      { name: 'Express', description: 'Livraison 24 à 48 h', price_cents: 1290, free_from_cents: 15000, active: 1, sort_order: 2 },
    ]);
  }

  if (!await count(quote_forms)) {
    const defaultFields = JSON.stringify([
      { name: 'project_type', label: 'Type de projet', type: 'select', required: true, options: ['Site vitrine', 'Boutique en ligne', 'Refonte', 'Autre'] },
      { name: 'budget', label: 'Budget estimatif', type: 'select', required: true, options: ['< 2 000 €', '2 000 - 5 000 €', '5 000 - 10 000 €', '10 000 € et +'] },
      { name: 'features', label: 'Besoins', type: 'textarea', required: true, placeholder: 'Décrivez votre projet…' },
    ]);
    await db.insert(quote_forms).values({
      title: 'Demande de devis',
      slug: 'demande-de-devis',
      description: 'Formulaire de demande de devis.',
      intro_html: '<p>Décrivez votre besoin en quelques minutes.</p>',
      cta_label: 'Envoyer ma demande',
      success_message: 'Merci, votre demande a bien été envoyée.',
      fields_json: defaultFields,
      published: 1,
    });
  }

  console.log(`[seed] base « ${DB_NAME} » prete.`);
}

seed()
  .then(() => closeDb())
  .catch(async (err) => {
    console.error('[seed] echec :', err);
    await closeDb().catch(() => {});
    process.exit(1);
  });
