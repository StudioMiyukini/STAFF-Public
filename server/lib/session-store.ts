/*
 * @id     cmscore.lib_session_store
 * @do     definir_pg_session_store
 * @role   securite
 * @layer  infra
 * @human  lib serveur — module « session-store ».
 */
import session from 'express-session';
import { pool } from '../db/client';

/**
 * Store de session persistant adosse a PostgreSQL (table `sessions`).
 *
 * Remplace le MemoryStore : les sessions survivent aux redemarrages et aux
 * deploiements, et plusieurs instances du serveur peuvent partager la meme base
 * (montee en charge horizontale) — ce que le fichier SQLite ne permettait pas.
 *
 * L'API d'express-session etant a callbacks, l'asynchronisme de pg reste invisible
 * du reste de l'application.
 */
export class PgSessionStore extends session.Store {
  private expiry(sess: session.SessionData): number {
    const exp = sess?.cookie?.expires ? new Date(sess.cookie.expires).getTime() : null;
    if (exp) return exp;
    const maxAge = sess?.cookie?.maxAge;
    if (typeof maxAge === 'number') return Date.now() + maxAge;
    return Date.now() + 8 * 60 * 60 * 1000;
  }

  get(sid: string, cb: (err?: unknown, session?: session.SessionData | null) => void): void {
    pool.query<{ data: string; expires: string }>('SELECT data, expires FROM sessions WHERE sid = $1', [sid])
      .then(({ rows }) => {
        const row = rows[0];
        if (!row) { cb(null, null); return; }
        // Session expiree : on la supprime au passage plutot que d'attendre la purge.
        if (Number(row.expires) && Number(row.expires) < Date.now()) {
          pool.query('DELETE FROM sessions WHERE sid = $1', [sid]).catch(() => {});
          cb(null, null);
          return;
        }
        cb(null, JSON.parse(row.data));
      })
      .catch(cb);
  }

  set(sid: string, sess: session.SessionData, cb?: (err?: unknown) => void): void {
    pool.query(
      `INSERT INTO sessions (sid, data, expires) VALUES ($1, $2, $3)
       ON CONFLICT (sid) DO UPDATE SET data = EXCLUDED.data, expires = EXCLUDED.expires`,
      [sid, JSON.stringify(sess), this.expiry(sess)],
    ).then(() => cb?.()).catch(err => cb?.(err));
  }

  destroy(sid: string, cb?: (err?: unknown) => void): void {
    pool.query('DELETE FROM sessions WHERE sid = $1', [sid]).then(() => cb?.()).catch(err => cb?.(err));
  }

  touch(sid: string, sess: session.SessionData, cb?: (err?: unknown) => void): void {
    pool.query('UPDATE sessions SET expires = $1 WHERE sid = $2', [this.expiry(sess), sid])
      .then(() => cb?.()).catch(err => cb?.(err));
  }

  /** Purge les sessions expirees (appelee periodiquement depuis server/index.ts). */
  prune(): void {
    pool.query('DELETE FROM sessions WHERE expires < $1', [Date.now()]).catch(() => {});
  }
}
