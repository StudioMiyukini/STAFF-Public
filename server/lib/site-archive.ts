/*
 * @id     cmscore.lib_site_archive
 * @do     data_file
 * @role   orchestration
 * @layer  infra
 * @human  lib serveur — module « site-archive ».
 */
import fs from 'node:fs';
import path from 'node:path';
import { pool, sqlRaw } from '../db/client';
import { UPLOADS_DIR, DB_NAME } from '../env';
import { packArchive, unpackArchive, type ArchiveEntry } from './archive';

// ─────────────────────────────────────────────────────────────────────────────
// Export / import complet d'un site : donnees + medias, en un fichier .tar.gz.
//
// C'est un VIDAGE LOGIQUE (JSON), pas une copie de fichier de base : l'archive
// reste lisible, se reimporte dans une autre version de PostgreSQL, chez un autre
// hebergeur, et sert aussi bien de sauvegarde que de graine pour un nouveau site.
//
// La meme implementation sert la route HTTP (/api/admin/export) et la ligne de
// commande (npm run export), pour qu'une sauvegarde soit strictement identique
// qu'elle vienne du back-office ou d'une tache planifiee.
// ─────────────────────────────────────────────────────────────────────────────

export const DATA_FILE = 'data.json';
export const ARCHIVE_FORMAT = 'cms-master/1';

// Jamais exporte : les sessions. Les reimporter deconnecterait tout le monde,
// y compris l'administrateur en train de lancer la restauration.
const SKIP_TABLES = new Set(['sessions']);

/** Tables applicatives du schema courant. */
export async function listTables(): Promise<string[]> {
  const { rows } = await sqlRaw(
    `SELECT tablename FROM pg_tables WHERE schemaname = current_schema() ORDER BY tablename`);
  return rows.map(r => String(r.tablename)).filter(t => !SKIP_TABLES.has(t));
}

/** Colonnes d'une table, dans l'ordre du schema. */
async function listColumns(table: string): Promise<string[]> {
  const { rows } = await sqlRaw(
    `SELECT column_name FROM information_schema.columns
      WHERE table_schema = current_schema() AND table_name = $1
      ORDER BY ordinal_position`, [table]);
  return rows.map(r => String(r.column_name));
}

/** Fichiers d'un dossier, en chemins relatifs (recursif). */
function walk(dir: string, base = dir): Array<{ rel: string; abs: string }> {
  if (!fs.existsSync(dir)) return [];
  const out: Array<{ rel: string; abs: string }> = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(abs, base));
    else out.push({ rel: path.relative(base, abs).split(path.sep).join('/'), abs });
  }
  return out;
}

export interface ExportResult { archive: Buffer; tables: number; rows: number; uploads: number }

/** Produit l'archive complete du site (donnees + medias). */
export async function exportSite(): Promise<ExportResult> {
  const tables = await listTables();
  const data: Record<string, unknown[]> = {};
  let rows = 0;
  for (const t of tables) {
    const res = await sqlRaw(`SELECT * FROM "${t}"`);
    data[t] = res.rows;
    rows += res.rows.length;
  }

  const entries: ArchiveEntry[] = [{
    name: DATA_FILE,
    data: Buffer.from(JSON.stringify({
      format: ARCHIVE_FORMAT,
      database: DB_NAME,
      generatedAt: new Date().toISOString(),
      tables: data,
    }, null, 1), 'utf8'),
  }];

  const files = walk(UPLOADS_DIR);
  for (const f of files) entries.push({ name: `uploads/${f.rel}`, data: fs.readFileSync(f.abs) });

  return { archive: await packArchive(entries), tables: tables.length, rows, uploads: files.length };
}

export interface ImportResult { tables: number; rows: number; uploads: number }

/**
 * Restaure une archive dans la base courante.
 *
 * Les donnees sont remplacees dans UNE transaction : une archive corrompue laisse
 * le site intact plutot qu'a moitie restaure. Les medias sont ecrits apres le
 * COMMIT, le systeme de fichiers n'etant pas transactionnel.
 */
export async function importSite(archive: Buffer): Promise<ImportResult> {
  const entries = await unpackArchive(archive);
  const dataEntry = entries.find(e => e.name === DATA_FILE || e.name.endsWith(`/${DATA_FILE}`));
  if (!dataEntry) throw new Error(`${DATA_FILE} introuvable dans l'archive.`);

  const payload = JSON.parse(dataEntry.data.toString('utf8'));
  if (payload?.format !== ARCHIVE_FORMAT) {
    throw new Error(`Format d'archive inattendu (${payload?.format ?? 'inconnu'}).`);
  }

  const present = new Set(await listTables());
  const client = await pool.connect();
  let tables = 0, rows = 0;

  try {
    await client.query('BEGIN');
    // Les tables se referencent entre elles : on differe les contraintes plutot
    // que d'imposer un ordre d'insertion fragile.
    await client.query('SET CONSTRAINTS ALL DEFERRED');

    for (const [table, tableRows] of Object.entries(payload.tables as Record<string, Record<string, unknown>[]>)) {
      if (!present.has(table) || SKIP_TABLES.has(table)) continue;

      // Seules les colonnes communes sont reprises : une archive plus ancienne
      // (colonne absente) ou plus recente (colonne inconnue) reste importable.
      const columns = await listColumns(table);
      const usable = columns.filter(c => tableRows.some(r => c in r));
      await client.query(`DELETE FROM "${table}"`);

      if (usable.length) {
        const list = usable.map(c => `"${c}"`).join(', ');
        const holes = usable.map((_, i) => `$${i + 1}`).join(', ');
        for (const row of tableRows) {
          await client.query(`INSERT INTO "${table}" (${list}) VALUES (${holes})`,
            usable.map(c => (row[c] === undefined ? null : row[c])));
          rows++;
        }
      }

      // Sequence des identifiants : sans ce recalage, le prochain INSERT reutiliserait
      // un identifiant deja pris et echouerait sur la cle primaire.
      if (columns.includes('id')) {
        await client.query(`
          SELECT setval(pg_get_serial_sequence($1, 'id'),
                        COALESCE((SELECT MAX(id) FROM "${table}"), 1),
                        (SELECT MAX(id) IS NOT NULL FROM "${table}"))
           WHERE pg_get_serial_sequence($1, 'id') IS NOT NULL
        `, [table]);
      }
      tables++;
    }
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    throw err;
  } finally {
    client.release();
  }

  let uploads = 0;
  for (const e of entries) {
    const m = e.name.match(/^(?:.*\/)?uploads\/(.+)$/);
    if (!m) continue;
    // Anti-traversee : un nom d'entree force ne doit pas ecrire hors de uploads/.
    const dest = path.resolve(UPLOADS_DIR, m[1]);
    if (!dest.startsWith(path.resolve(UPLOADS_DIR) + path.sep)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, e.data);
    uploads++;
  }

  return { tables, rows, uploads };
}
