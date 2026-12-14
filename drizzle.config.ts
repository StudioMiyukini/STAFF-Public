/*
 * @id     cmscore.drizzle_config
 * @do     define_config
 * @role   config
 * @layer  infra
 * @human  module — module « drizzle.config ».
 */
import { defineConfig } from 'drizzle-kit';

/**
 * Drizzle Kit — generation et inspection du schema PostgreSQL.
 *
 * Le schema est aussi materialise au demarrage par server/db/client.ts (DDL
 * idempotent) : drizzle-kit sert surtout a `db:studio` et a produire des
 * migrations versionnees quand le projet en a besoin.
 */
export default defineConfig({
  schema: './server/db/schema.ts',
  out: './server/db/migrations',
  dialect: 'postgresql',
  dbCredentials: {
    url: process.env.DATABASE_URL
      || `postgresql://${process.env.PGUSER || 'postgres'}:${process.env.PGPASSWORD || 'postgres'}`
       + `@${process.env.PGHOST || 'localhost'}:${process.env.PGPORT || 5432}/${process.env.PGDATABASE || 'cms_master'}`,
  },
  verbose: true,
  strict: true,
});
