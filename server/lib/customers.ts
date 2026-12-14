/*
 * @id     cmscore.lib_customers
 * @do     get_or_create_customer_by_email
 * @role   orchestration
 * @layer  infra
 * @human  lib serveur — module « customers ».
 */
import { hashPassword } from './password';
import { eq, sql } from 'drizzle-orm';
import { db, one } from '../db/client';
import { customers } from '../db/schema';
import type { Customer } from '../db/schema';

// Résout un client par email pour rattacher une commande. Renvoie aussi `created` :
// SÉCURITÉ — un checkout invité ne doit JAMAIS ouvrir de session sur un compte EXISTANT
// (l'email ne prouve pas l'identité → sinon prise de contrôle de compte). Les appelants
// n'ouvrent une session que si `created` est vrai (compte invité neuf, sans données).
export async function getOrCreateCustomerByEmail({ name = '', email = '', phone = '', company = '', address = '' }: { name?: string; email?: string; phone?: string; company?: string; address?: string; } = {}): Promise<{ customer: Customer | null; created: boolean }> {
  const normalizedEmail = String(email || '').trim().toLowerCase();
  if (!normalizedEmail) return { customer: null, created: false };
  const existing = await one(db.select().from(customers).where(eq(customers.email, normalizedEmail)));
  if (existing) {
    const updated = await one(db.update(customers).set({
      name: name || existing.name || '',
      phone: phone || existing.phone || '',
      company: company || existing.company || '',
      address: address || existing.address || '',
      updated_at: sql`(now() AT TIME ZONE 'utc')::text`,
    }).where(eq(customers.id, existing.id)).returning());
    return { customer: updated ?? existing, created: false };
  }
  const passwordHash = hashPassword(Math.random().toString(36).slice(2) + Date.now().toString(36));
  const inserted = await one(db.insert(customers).values({
    name: name || normalizedEmail,
    email: normalizedEmail,
    password_hash: passwordHash,
    phone: phone || '',
    company: company || '',
    address: address || '',
  }).returning());
  return { customer: inserted ?? null, created: !!inserted };
}
