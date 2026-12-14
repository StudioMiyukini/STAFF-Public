/*
 * @id     cmscore.routes_dashboard
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « dashboard ».
 */
import { Router } from 'express';
import { sql, eq, desc, inArray } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { db, one } from '../db/client';
import { pages, products, orders, customers, quote_forms, quote_submissions } from '../db/schema';
import { requireAuth } from '../lib/auth';
import type { DashboardStats, RecentActivity } from '../../shared/types';

const router = Router();

router.get('/api/admin/dashboard/stats', requireAuth, async (_req, res) => {
  const count = async (table: PgTable) => Number((await one(db.select({ c: sql<number>`COUNT(*)` }).from(table)))?.c ?? 0);
  const stats: DashboardStats = {
    totalRevenueCents: Number((await one(db.select({ rev: sql<number>`COALESCE(SUM(total_cents), 0)` }).from(orders).where(inArray(orders.status, ['completed', 'processing']))))?.rev ?? 0),
    pages: await count(pages),
    draftPages: Number((await one(db.select({ c: sql<number>`COUNT(*)` }).from(pages).where(eq(pages.published, 0))))?.c ?? 0),
    products: await count(products),
    publishedProducts: Number((await one(db.select({ c: sql<number>`COUNT(*)` }).from(products).where(eq(products.published, 1))))?.c ?? 0),
    orders: await count(orders),
    pendingOrders: Number((await one(db.select({ c: sql<number>`COUNT(*)` }).from(orders).where(eq(orders.status, 'pending'))))?.c ?? 0),
    customers: await count(customers),
    quoteForms: await count(quote_forms),
    quoteSubmissions: await count(quote_submissions),
    newQuotes: Number((await one(db.select({ c: sql<number>`COUNT(*)` }).from(quote_submissions).where(eq(quote_submissions.status, 'new'))))?.c ?? 0),
  };
  res.json(stats);
});

router.get('/api/admin/dashboard/activity', requireAuth, async (_req, res) => {
  const latestPages = await db.select({ id: pages.id, title: pages.title, slug: pages.slug, published: pages.published, updated_at: pages.updated_at }).from(pages).orderBy(desc(pages.updated_at), desc(pages.id)).limit(5);
  const latestOrders = await db.select({ id: orders.id, order_number: orders.order_number, customer_name: orders.customer_name, customer_email: orders.customer_email, total_cents: orders.total_cents, status: orders.status }).from(orders).orderBy(desc(orders.id)).limit(5);
  const latestQuotes = await db
    .select({ id: quote_submissions.id, customer_name: quote_submissions.customer_name, customer_email: quote_submissions.customer_email, status: quote_submissions.status, form_title: quote_forms.title })
    .from(quote_submissions)
    .innerJoin(quote_forms, eq(quote_forms.id, quote_submissions.quote_form_id))
    .orderBy(desc(quote_submissions.id))
    .limit(5);
  const activity: RecentActivity = {
    latestPages: latestPages.map(p => ({ ...p, updated_at: p.updated_at ?? '' })),
    latestOrders,
    latestQuotes,
  };
  res.json(activity);
});

export default router;
