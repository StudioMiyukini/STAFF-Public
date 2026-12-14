/*
 * @id     cmscore.routes_quote_forms
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « quote-forms ».
 */
import { Router } from 'express';
import { z } from 'zod';
import { desc, eq, sql } from 'drizzle-orm';
import { db, one } from '../db/client';
import { quote_forms, quote_submissions } from '../db/schema';
import { requireAuth } from '../lib/auth';
import { requirePermission } from '../lib/permissions';
import { slugify } from '../lib/utils';

const router = Router();

const quoteFormInput = z.object({
  title: z.string().min(1),
  slug: z.string().optional(),
  description: z.string().optional().default(''),
  intro_html: z.string().optional().default(''),
  cta_label: z.string().optional().default('Envoyer ma demande'),
  success_message: z.string().optional().default('Votre demande de devis a bien été envoyée.'),
  recipient_email: z.string().optional().default(''),
  fields_json: z.string().optional().default('[]'),
  blocks_json: z.string().optional().default('[]'),
  published: z.coerce.number().int().min(0).max(1).default(1),
});

router.get('/api/admin/quote-forms', requireAuth, async (_req, res) => {
  const forms = await db.select({
    id: quote_forms.id,
    title: quote_forms.title,
    slug: quote_forms.slug,
    description: quote_forms.description,
    published: quote_forms.published,
    submissions_count: sql<number>`(SELECT COUNT(*) FROM quote_submissions WHERE quote_form_id = ${quote_forms.id})`.as('submissions_count'),
  }).from(quote_forms).orderBy(desc(quote_forms.id));
  res.json(forms);
});

router.get('/api/admin/quote-forms/:id', requireAuth, async (req, res) => {
  const form = await one(db.select().from(quote_forms).where(eq(quote_forms.id, Number(req.params.id))));
  if (!form) { res.status(404).json({ error: 'Not found' }); return; }
  res.json(form);
});

router.post('/api/admin/quote-forms', requirePermission('content.write'), async (req, res) => {
  const parsed = quoteFormInput.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  const data = parsed.data;
  const slug = slugify(data.slug || data.title);
  try {
    const result = await one(db.insert(quote_forms).values({ ...data, slug }).returning());
    res.status(201).json(result);
  } catch (e: any) {
    res.status(409).json({ error: 'Slug déjà utilisé', detail: e.message });
  }
});

router.put('/api/admin/quote-forms/:id', requirePermission('content.write'), async (req, res) => {
  const parsed = quoteFormInput.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  const data = parsed.data;
  const slug = slugify(data.slug || data.title);
  const updated = await one(db.update(quote_forms).set({ ...data, slug, updated_at: sql`(now() AT TIME ZONE 'utc')::text` }).where(eq(quote_forms.id, Number(req.params.id))).returning());
  if (!updated) { res.status(404).json({ error: 'Not found' }); return; }
  res.json(updated);
});

router.delete('/api/admin/quote-forms/:id', requirePermission('content.delete'), async (req, res) => {
  await db.delete(quote_forms).where(eq(quote_forms.id, Number(req.params.id)));
  res.json({ ok: true });
});

// ===== Submissions =====
router.get('/api/admin/quote-submissions', requireAuth, async (_req, res) => {
  const list = await db.select({
    id: quote_submissions.id,
    customer_name: quote_submissions.customer_name,
    customer_email: quote_submissions.customer_email,
    customer_company: quote_submissions.customer_company,
    status: quote_submissions.status,
    created_at: quote_submissions.created_at,
    computed_total_cents: quote_submissions.computed_total_cents,
    form_title: quote_forms.title,
    form_slug: quote_forms.slug,
  }).from(quote_submissions).innerJoin(quote_forms, eq(quote_forms.id, quote_submissions.quote_form_id)).orderBy(desc(quote_submissions.id));
  res.json(list);
});

router.get('/api/admin/quote-submissions/:id', requireAuth, async (req, res) => {
  const sub = await one(db.select({
    id: quote_submissions.id,
    customer_name: quote_submissions.customer_name,
    customer_email: quote_submissions.customer_email,
    customer_company: quote_submissions.customer_company,
    payload_json: quote_submissions.payload_json,
    notes: quote_submissions.notes,
    status: quote_submissions.status,
    created_at: quote_submissions.created_at,
    computed_total_cents: quote_submissions.computed_total_cents,
    form_title: quote_forms.title,
    form_slug: quote_forms.slug,
  }).from(quote_submissions).innerJoin(quote_forms, eq(quote_forms.id, quote_submissions.quote_form_id)).where(eq(quote_submissions.id, Number(req.params.id))));
  if (!sub) { res.status(404).json({ error: 'Not found' }); return; }
  res.json(sub);
});

router.delete('/api/admin/quote-submissions/:id', requirePermission('contacts.manage'), async (req, res) => {
  await db.delete(quote_submissions).where(eq(quote_submissions.id, Number(req.params.id)));
  res.json({ ok: true });
});

export default router;
