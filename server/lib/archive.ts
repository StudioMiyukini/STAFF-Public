/*
 * @id     cmscore.lib_archive
 * @do     definir_types_archive_entry
 * @role   orchestration
 * @layer  infra
 * @human  lib serveur — module « archive ».
 */
import zlib from 'node:zlib';
import { promisify } from 'node:util';

// ─────────────────────────────────────────────────────────────────────────────
// Archive tar.gz minimale, en Node pur.
//
// L'ancienne implementation appelait PowerShell (Compress-Archive), ce qui liait
// la sauvegarde a Windows. Un socle destine a etre deploye sur un serveur — donc
// le plus souvent sous Linux — ne peut pas dependre de l'OS pour ses exports.
//
// On implemente donc le strict necessaire du format tar (en-tetes ustar, 512 octets)
// et on delegue la compression a zlib, qui est integre a Node.
// ─────────────────────────────────────────────────────────────────────────────

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);

const BLOCK = 512;

export interface ArchiveEntry { name: string; data: Buffer }

function pad(value: string, length: number): Buffer {
  const buf = Buffer.alloc(length, 0);
  buf.write(value.slice(0, length - 1), 'utf8');
  return buf;
}

/** Champ numerique tar : octal, cale a droite, termine par un espace + NUL. */
function octal(value: number, length: number): Buffer {
  const text = value.toString(8).padStart(length - 2, '0') + ' \0';
  return Buffer.from(text, 'ascii');
}

function header(name: string, size: number): Buffer {
  const h = Buffer.alloc(BLOCK, 0);
  pad(name, 100).copy(h, 0);
  octal(0o644, 8).copy(h, 100);      // mode
  octal(0, 8).copy(h, 108);          // uid
  octal(0, 8).copy(h, 116);          // gid
  octal(size, 12).copy(h, 124);      // taille
  octal(0, 12).copy(h, 136);         // mtime (0 : archives reproductibles)
  h.write('        ', 148, 8, 'ascii'); // somme de controle : espaces pendant le calcul
  h.write('0', 156, 1, 'ascii');     // type : fichier normal
  h.write('ustar\0', 257, 6, 'ascii');
  h.write('00', 263, 2, 'ascii');

  let sum = 0;
  for (const byte of h) sum += byte;
  h.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'ascii');
  return h;
}

/** Assemble les entrees en une archive tar.gz. */
export async function packArchive(entries: ArchiveEntry[]): Promise<Buffer> {
  const parts: Buffer[] = [];
  for (const e of entries) {
    parts.push(header(e.name, e.data.length), e.data);
    const remainder = e.data.length % BLOCK;
    if (remainder) parts.push(Buffer.alloc(BLOCK - remainder, 0));
  }
  parts.push(Buffer.alloc(BLOCK * 2, 0)); // fin d'archive : deux blocs nuls
  return gzip(Buffer.concat(parts), { level: 6 });
}

/** Relit une archive produite par packArchive. Ignore les entrees non regulieres. */
export async function unpackArchive(archive: Buffer): Promise<ArchiveEntry[]> {
  const buf = await gunzip(archive);
  const out: ArchiveEntry[] = [];
  let offset = 0;

  while (offset + BLOCK <= buf.length) {
    const head = buf.subarray(offset, offset + BLOCK);
    if (head.every(b => b === 0)) break; // fin d'archive

    const name = head.subarray(0, 100).toString('utf8').replace(/\0.*$/, '');
    const sizeField = head.subarray(124, 136).toString('ascii').replace(/[\0 ]/g, '');
    const size = parseInt(sizeField, 8) || 0;
    const type = head.subarray(156, 157).toString('ascii');
    offset += BLOCK;

    if (type === '0' || type === '\0') {
      out.push({ name, data: buf.subarray(offset, offset + size) });
    }
    offset += Math.ceil(size / BLOCK) * BLOCK;
  }
  return out;
}
