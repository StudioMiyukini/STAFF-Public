/*
 * @id     cmscore.scripts_create_admin
 * @do     fournir_create_admin
 * @role   orchestration
 * @layer  infra
 * @human  module — module « create-admin ».
 */
/* Cree ou met a jour un compte d'administration.
   Depanne le cas ou plus personne ne peut se connecter (mot de passe perdu).

   Usage :
     npm run admin:create -- <identifiant> <mot-de-passe> [role]
     USERNAME=... PASSWORD=... ROLE=owner tsx scripts/create-admin.ts

   Roles : owner | admin | editor | author | viewer  (defaut : owner) */
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { db, initDb, closeDb, one } from '../server/db/client';
import { admins } from '../server/db/schema';
import { ROLES, type Role } from '../shared/capabilities';
import { DB_NAME } from '../server/env';

async function main() {
  const username = process.env.USERNAME || process.argv[2];
  const password = process.env.PASSWORD || process.argv[3];
  const role = (process.env.ROLE || process.argv[4] || 'owner') as Role;

  if (!username || !password) {
    console.error('Usage : npm run admin:create -- <identifiant> <mot-de-passe> [role]');
    process.exit(1);
  }
  if (password.length < 10) {
    console.error('✗ Mot de passe trop court (10 caracteres minimum).');
    process.exit(1);
  }
  if (!ROLES.some(r => r.key === role)) {
    console.error(`✗ Role inconnu « ${role} ». Attendu : ${ROLES.map(r => r.key).join(', ')}`);
    process.exit(1);
  }

  await initDb();
  const hash = bcrypt.hashSync(password, 10);
  const existing = await one(db.select().from(admins).where(eq(admins.username, username)));

  if (existing) {
    await db.update(admins).set({ password_hash: hash, role, active: 1 }).where(eq(admins.id, existing.id));
    console.log(`✓ Compte « ${username} » mis a jour (mot de passe change, role ${role}, actif).`);
  } else {
    await db.insert(admins).values({ username, password_hash: hash, display_name: username, role, active: 1 });
    console.log(`✓ Compte « ${username} » cree avec le role ${role}.`);
  }

  const all = await db.select({ username: admins.username, role: admins.role, active: admins.active }).from(admins);
  console.log(`Comptes de « ${DB_NAME} » :`);
  for (const a of all) console.log(`  - ${a.username} (${a.role})${a.active ? '' : ' [desactive]'}`);
}

main().then(() => closeDb()).catch(async (e) => {
  console.error('✗', e.message);
  await closeDb().catch(() => {});
  process.exit(1);
});
