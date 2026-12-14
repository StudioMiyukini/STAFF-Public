/*
 * @id     staff.scripts.mscm_index
 * @do     generer_et_verifier_index_mscm
 * @role   exploitation
 * @layer  outil
 * @human  Staff : index MSCM du code — lance la CLI commune (mip-studio/mscm) qui écrit mscm_index/*.json, puis mscm_index/STAFF.md (carte lisible des modules staff.*) ; --check vérifie index à jour, intégrité (doublons, orphelins, cycles) et en-têtes complets de chaque module de Staff.
 *
 *   cd apps/staff && npm run mscm          régénère l'index
 *   cd apps/staff && npm run mscm:check    vérifie (échoue si périmé, incomplet ou incohérent)
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const RACINE = path.resolve(import.meta.dirname, '..');
const SORTIE = path.join(RACINE, 'mscm_index');
const CLI = path.resolve(RACINE, '../../mip-studio/mscm/src/mscm.ts');
const TSX = path.resolve(RACINE, '../../node_modules/.bin/tsx');
const CHECK = process.argv.includes('--check');

/** Modules propres à Staff : chacun doit porter un en-tête complet (@id @do @role @layer @human). */
const PERIMETRE = ['server/staff', 'server/roles', 'relais', 'shared', 'scripts', 'outils', 'hebergement', 'eq/eq', 'mscm_namespaces.ts',
  'client/src/pages/Staff.tsx', 'client/src/pages/StaffInterdits.tsx', 'client/src/pages/Roles.tsx', 'client/src/components/StaffCadre.tsx',
  'client/src/lib/staff-theme.ts', 'client/src/staff.css'];
const EXT = /\.(ts|tsx|mts|mjs|js|sh|css)$|\/eq$/;
const CHAMPS = ['id', 'do', 'role', 'layer', 'human'] as const;

function fichiersDu(p: string): string[] {
  const abs = path.join(RACINE, p);
  if (!fs.existsSync(abs)) return [];
  if (fs.statSync(abs).isFile()) return [p];
  return fs.readdirSync(abs, { withFileTypes: true }).flatMap((e) => (e.name.startsWith('.') || e.name === 'node_modules' ? [] : fichiersDu(path.join(p, e.name))));
}

/** En-têtes manquants ou incomplets dans le périmètre de Staff (les 30 premières lignes ; registre : tous ses blocs). */
function entetesIncomplets(): string[] {
  const out: string[] = [];
  for (const f of PERIMETRE.flatMap(fichiersDu).filter((f) => EXT.test(f))) {
    const tete = fs.readFileSync(path.join(RACINE, f), 'utf8').split('\n').slice(0, 30).join('\n');
    const manque = CHAMPS.filter((c) => !new RegExp(`^\\s*(?:\\*|//|#)?\\s*@${c}\\s+\\S`, 'm').test(tete));
    if (manque.length) out.push(`${f} : ${manque.map((c) => '@' + c).join(', ')} manquant(s)`);
  }
  return out;
}

interface Bloc { id: string; file: string; role: string; layer: string; do: string; human: string; start_line: number }
const echap = (t: string) => String(t ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

/** Carte lisible des modules staff.* (et totaux du socle), déterministe : dérivée de blocks.json seulement. */
function carte(blocs: Bloc[], empreinte: string): string {
  const staff = blocs.filter((b) => b.id === 'staff' || b.id.startsWith('staff.')).sort((a, b) => a.id.localeCompare(b.id));
  const autres = blocs.length - staff.length;
  const familles = new Map<string, Bloc[]>();
  for (const b of staff) {
    const seg = b.id.split('.');
    const fam = seg.length <= 2 ? (['shared', 'roles', 'scripts', 'outils', 'hebergement', 'relais', 'ui', 'maquettes'].includes(seg[1] ?? '') ? `staff.${seg[1]}` : 'staff (hub, server/staff)') : `staff.${seg[1]}`;
    familles.set(fam, [...(familles.get(fam) ?? []), b]);
  }
  const l = [
    '<!-- Fichier GÉNÉRÉ par `npm run mscm` (scripts/mscm-index.ts) : ne pas éditer. -->',
    '# Index MSCM de Staff',
    '',
    `Empreinte de l'index : \`${empreinte}\` · ${staff.length} blocs Staff · ${autres} blocs du socle CMS-CORE et du kit d'interface (cmscore.*, ui.*).`,
    'Index complet (JSON, schéma MSCM commun) : `registry.json`, `blocks.json`, `hierarchy.json`, `graph.json`, `layers.json`, `domains.json`… dans ce dossier.',
    'Régénérer : `cd apps/staff && npm run mscm` · vérifier : `npm run mscm:check`.',
    '',
  ];
  for (const [fam, bs] of [...familles.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    l.push(`## ${fam}`, '', '| @id | fichier | couche | rôle | résumé |', '|---|---|---|---|---|');
    for (const b of bs) l.push(`| \`${b.id}\` | \`${b.file}${b.start_line > 3 ? ':' + b.start_line : ''}\` | ${echap(b.layer)} | ${echap(b.role)} | ${echap(b.human).slice(0, 220)} |`);
    l.push('');
  }
  return l.join('\n');
}

function lancerCli(verifier: boolean): number {
  const r = spawnSync(TSX, [CLI, '--racine', RACINE, '--sortie', SORTIE, '--projet', 'staff', ...(verifier ? ['--verifier'] : [])], { encoding: 'utf8' });
  process.stdout.write(r.stdout ?? '');
  process.stderr.write(r.stderr ?? '');
  return r.status ?? 1;
}

const erreurs: string[] = [];
const code = lancerCli(CHECK);
if (code !== 0) erreurs.push(CHECK ? 'index MSCM périmé ou intégrité en défaut (voir ci-dessus)' : 'intégrité MSCM en défaut (voir ci-dessus)');
const blocs: Bloc[] = JSON.parse(fs.readFileSync(path.join(SORTIE, 'blocks.json'), 'utf8'));
const empreinte = JSON.parse(fs.readFileSync(path.join(SORTIE, 'registry.json'), 'utf8')).empreinte ?? '';
const texte = carte(blocs, empreinte);
const fichierCarte = path.join(SORTIE, 'STAFF.md');
if (CHECK) {
  if (!fs.existsSync(fichierCarte) || fs.readFileSync(fichierCarte, 'utf8') !== texte) erreurs.push('mscm_index/STAFF.md périmé : lancer `npm run mscm`');
} else fs.writeFileSync(fichierCarte, texte);
erreurs.push(...entetesIncomplets().map((e) => `en-tête incomplet : ${e}`));
if (erreurs.length) { for (const e of erreurs) console.error('✗ ' + e); process.exit(1); }
console.log(CHECK ? 'Staff : index MSCM à jour, en-têtes complets.' : `Staff : index écrit (${fichierCarte}).`);
