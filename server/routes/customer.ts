/*
 * @id     cmscore.routes_customer
 * @do     router
 * @role   orchestration
 * @layer  infra
 * @human  route serveur — module « customer ».
 */
import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { hashPassword, verifyPassword, loginCheck } from '../lib/password';
import { z } from 'zod';
import { strongPassword } from '../lib/password';
import { eq, desc, asc, and, sql } from 'drizzle-orm';
import { db, one } from '../db/client';
import { customers, orders, order_items, user_files } from '../db/schema';
import { requireCustomerAuth, isCustomerAuthed } from '../lib/auth';
import { streamInvoicePdf } from '../lib/invoice';
import { rateLimit } from '../lib/rate-limit';
import { parseBody, parseId, badRequest, notFound } from '../lib/http';
import { CLOUD_DIR } from '../env';

const router = Router();
fs.mkdirSync(CLOUD_DIR, { recursive: true });

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 15, message: 'Trop de tentatives. Réessaie plus tard.' });

const registerSchema = z.object({
  name: z.string().min(1),
  email: z.string().email(),
  password: strongPassword,
  phone: z.string().optional().default(''),
  company: z.string().optional().default(''),
  address: z.string().optional().default(''),
});

router.post('/api/customer/register', authLimiter, async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }
  const email = parsed.data.email.toLowerCase().trim();
  const existing = await one(db.select().from(customers).where(eq(customers.email, email)));
  if (existing) { res.status(409).json({ error: 'Email déjà utilisé' }); return; }
  const hash = hashPassword(parsed.data.password);
  const c = await one(db.insert(customers).values({
    name: parsed.data.name,
    email,
    password_hash: hash,
    phone: parsed.data.phone,
    company: parsed.data.company,
    address: parsed.data.address,
  }).returning());
  if (!c) throw new Error('Création du compte impossible');
  // Anti-fixation de session à l'inscription, en préservant le panier en cours.
  const keep = { cart: req.session.cart, couponCode: req.session.couponCode, shippingMethodId: req.session.shippingMethodId };
  req.session.regenerate((err) => {
    if (err) { res.status(500).json({ error: 'Erreur de session' }); return; }
    Object.assign(req.session, keep);
    req.session.customer = { id: c.id, name: c.name, email: c.email, phone: c.phone, company: c.company, address: c.address };
    req.session.save(() => res.status(201).json({ id: c.id, name: c.name, email: c.email }));
  });
});

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(1) });

router.post('/api/customer/login', authLimiter, async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: 'Identifiants invalides' }); return; }
  const c = await one(db.select().from(customers).where(eq(customers.email, parsed.data.email.toLowerCase().trim())));
  // loginCheck exécute bcrypt même sans compte : pas d'énumération par le temps de réponse.
  const check = loginCheck(parsed.data.password, c?.password_hash);
  if (!c || !check.ok) { res.status(401).json({ error: 'Identifiants invalides' }); return; }
  if (check.upgrade) {
    await db.update(customers).set({ password_hash: hashPassword(parsed.data.password) }).where(eq(customers.id, c.id));
  }
  // Anti-fixation de session au login, en préservant le panier en cours.
  const keep = { cart: req.session.cart, couponCode: req.session.couponCode, shippingMethodId: req.session.shippingMethodId };
  req.session.regenerate((err) => {
    if (err) { res.status(500).json({ error: 'Erreur de session' }); return; }
    Object.assign(req.session, keep);
    req.session.customer = { id: c.id, name: c.name, email: c.email, phone: c.phone, company: c.company, address: c.address };
    req.session.save(() => res.json({ id: c.id, name: c.name, email: c.email }));
  });
});

router.post('/api/customer/logout', async (req, res) => {
  req.session.customer = null;
  res.json({ ok: true });
});

router.get('/api/customer/me', async (req, res) => {
  if (!isCustomerAuthed(req)) { res.status(401).json({ error: 'Not authenticated' }); return; }
  res.json(req.session.customer);
});

// ===== Profil =====
const profileSchema = z.object({
  name: z.string().min(1).max(200),
  phone: z.string().max(60).optional().default(''),
  company: z.string().max(200).optional().default(''),
  address: z.string().max(1000).optional().default(''),
});
router.put('/api/customer/me', requireCustomerAuth, async (req, res) => {
  const d = parseBody(profileSchema, req.body);
  const id = req.session.customer!.id;
  const c = await one(db.update(customers).set({ name: d.name, phone: d.phone, company: d.company, address: d.address, updated_at: sql`(now() AT TIME ZONE 'utc')::text` }).where(eq(customers.id, id)).returning());
  if (!c) throw notFound('Profil introuvable');
  req.session.customer = { id: c.id, name: c.name, email: c.email, phone: c.phone, company: c.company, address: c.address };
  res.json(req.session.customer);
});

const passwordSchema = z.object({ current: z.string().min(1), next: strongPassword });
router.put('/api/customer/password', requireCustomerAuth, async (req, res) => {
  const d = parseBody(passwordSchema, req.body);
  const id = req.session.customer!.id;
  const c = await one(db.select().from(customers).where(eq(customers.id, id)));
  if (!c || !verifyPassword(d.current, c.password_hash)) { res.status(403).json({ error: 'Mot de passe actuel incorrect' }); return; }
  await db.update(customers).set({ password_hash: hashPassword(d.next), updated_at: sql`(now() AT TIME ZONE 'utc')::text` }).where(eq(customers.id, id));
  res.json({ ok: true });
});

// ===== Cloud privé par profil (fichiers stockés sous CLOUD_DIR/<customerId>, jamais servis statiquement) =====
const CLOUD_MAX = 24 * 1024 * 1024; // 24 Mo par fichier (limite JSON 32mb dans index.ts)
const uploadSchema = z.object({ filename: z.string().min(1).max(255), dataUrl: z.string().min(1) });
const safeExt = (name: string) => { const m = name.match(/\.([a-zA-Z0-9]{1,8})$/); return m ? m[1].toLowerCase() : 'bin'; };
const fileDir = (cid: number) => { const d = path.join(CLOUD_DIR, String(cid)); fs.mkdirSync(d, { recursive: true }); return d; };

router.get('/api/customer/cloud', requireCustomerAuth, async (req, res) => {
  const cid = req.session.customer!.id;
  const files = await db.select().from(user_files).where(eq(user_files.customer_id, cid)).orderBy(desc(user_files.id));
  res.json(files.map(f => ({ id: f.id, original_name: f.original_name, mime: f.mime, size: f.size, created_at: f.created_at })));
});

router.post('/api/customer/cloud', requireCustomerAuth, async (req, res) => {
  const cid = req.session.customer!.id;
  const data = parseBody(uploadSchema, req.body);
  const m = data.dataUrl.match(/^data:([\w/+.\-]*);base64,(.+)$/s);
  if (!m) throw badRequest('Fichier invalide : data URL base64 attendue.');
  const mime = (m[1] || 'application/octet-stream').toLowerCase();
  const buf = Buffer.from(m[2], 'base64');
  if (!buf.length) throw badRequest('Fichier vide.');
  if (buf.length > CLOUD_MAX) throw badRequest('Fichier trop volumineux (max 24 Mo).');
  const base = data.filename.replace(/\.[^.]+$/, '').replace(/[^a-zA-Z0-9_-]+/g, '-').slice(0, 60) || 'fichier';
  const stored = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}-${base}.${safeExt(data.filename)}`;
  fs.writeFileSync(path.join(fileDir(cid), stored), buf);
  const rec = await one(db.insert(user_files).values({ customer_id: cid, original_name: data.filename, stored_name: stored, mime, size: buf.length }).returning());
  if (!rec) throw new Error('Enregistrement du fichier impossible');
  res.status(201).json({ id: rec.id, original_name: rec.original_name, mime: rec.mime, size: rec.size, created_at: rec.created_at });
});

router.get('/api/customer/cloud/:id/download', requireCustomerAuth, async (req, res) => {
  const cid = req.session.customer!.id;
  const f = await one(db.select().from(user_files).where(and(eq(user_files.id, parseId(String(req.params.id))), eq(user_files.customer_id, cid))));
  if (!f) throw notFound('Fichier introuvable');
  const abs = path.join(CLOUD_DIR, String(cid), f.stored_name);
  if (!fs.existsSync(abs)) throw notFound('Fichier absent du stockage');
  res.setHeader('Content-Type', f.mime || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(f.original_name)}`);
  fs.createReadStream(abs).pipe(res);
});

router.delete('/api/customer/cloud/:id', requireCustomerAuth, async (req, res) => {
  const cid = req.session.customer!.id;
  const f = await one(db.select().from(user_files).where(and(eq(user_files.id, parseId(String(req.params.id))), eq(user_files.customer_id, cid))));
  if (!f) throw notFound('Fichier introuvable');
  try { fs.unlinkSync(path.join(CLOUD_DIR, String(cid), f.stored_name)); } catch { /* déjà absent */ }
  await db.delete(user_files).where(eq(user_files.id, f.id));
  res.json({ ok: true });
});

router.get('/api/customer/orders', requireCustomerAuth, async (req, res) => {
  const list = await db.select().from(orders).where(eq(orders.customer_id, req.session.customer!.id)).orderBy(desc(orders.id));
  res.json(list);
});

router.get('/api/customer/orders/:id', requireCustomerAuth, async (req, res) => {
  const id = Number(req.params.id);
  const order = await one(db.select().from(orders).where(and(eq(orders.id, id), eq(orders.customer_id, req.session.customer!.id))));
  if (!order) { res.status(404).json({ error: 'Not found' }); return; }
  const items = await db.select().from(order_items).where(eq(order_items.order_id, id)).orderBy(asc(order_items.id));
  res.json({ order, items });
});

router.get('/api/customer/orders/:id/invoice.pdf', requireCustomerAuth, async (req, res) => {
  const id = Number(req.params.id);
  const order = await one(db.select().from(orders).where(and(eq(orders.id, id), eq(orders.customer_id, req.session.customer!.id))));
  if (!order) { res.status(404).json({ error: 'Not found' }); return; }
  const items = await db.select().from(order_items).where(eq(order_items.order_id, id)).orderBy(asc(order_items.id));
  streamInvoicePdf(res, order, items as any);
});

export default router;
