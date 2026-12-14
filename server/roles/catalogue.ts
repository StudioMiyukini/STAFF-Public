/*
 * @id     staff.roles.catalogue
 * @do     inventorier_skills_outils_machine
 * @role   orchestration
 * @layer  infra
 * @human  Staff : inventaire des plugins, skills, outils et CLI réellement présents sur la machine du hub (srv), pour l'atelier de rôles.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface PluginCatalogue { id: string; actifGlobal: boolean; skills: string[] }
export interface OutilMaisonCatalogue { nom: string; chemin: string; present: boolean }
export interface Catalogue {
  machine: string;
  disponible: boolean;
  raison?: string;
  clis: { claude: boolean; codex: boolean; grok?: boolean };
  plugins: PluginCatalogue[];
  outilsClaude: string[];
  outilsMaison: OutilMaisonCatalogue[];
}

/** Outils natifs de Claude Code utilisables dans les règles de permission. */
export const OUTILS_CLAUDE = ['Read', 'Glob', 'Grep', 'Edit', 'Write', 'NotebookEdit', 'Bash', 'WebFetch', 'WebSearch', 'Agent', 'TodoWrite'];

const existe = (p: string) => { try { fs.accessSync(p); return true; } catch { return false; } };
const sousDossiers = (p: string) => { try { return fs.readdirSync(p, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name); } catch { return []; } };

/** Skills d'un plugin installé : <cache>/<marketplace>/<plugin>/<version la plus récente>/skills/<nom>/SKILL.md (un niveau d'imbrication toléré). */
function skillsDuPlugin(dossierPlugin: string): string[] {
  const versions = sousDossiers(dossierPlugin)
    .map(v => ({ v, t: fs.statSync(path.join(dossierPlugin, v)).mtimeMs }))
    .sort((a, b) => b.t - a.t);
  if (!versions.length) return [];
  const racine = path.join(dossierPlugin, versions[0].v, 'skills');
  const out = new Set<string>();
  for (const s of sousDossiers(racine)) {
    if (existe(path.join(racine, s, 'SKILL.md'))) out.add(s);
    else for (const s2 of sousDossiers(path.join(racine, s))) if (existe(path.join(racine, s, s2, 'SKILL.md'))) out.add(s2);
  }
  return [...out].sort();
}

export function inventaireLocal(home = os.homedir()): Catalogue {
  let actifs: Record<string, boolean> = {};
  try { actifs = JSON.parse(fs.readFileSync(path.join(home, '.claude/settings.json'), 'utf8')).enabledPlugins ?? {}; } catch { /* réglages absents */ }
  const cache = path.join(home, '.claude/plugins/cache');
  const plugins: PluginCatalogue[] = [];
  for (const marche of sousDossiers(cache)) {
    for (const plugin of sousDossiers(path.join(cache, marche))) {
      const id = `${plugin}@${marche}`;
      plugins.push({ id, actifGlobal: actifs[id] === true, skills: skillsDuPlugin(path.join(cache, marche, plugin)).map(s => `${plugin}:${s}`) });
    }
  }
  plugins.sort((a, b) => a.id.localeCompare(b.id));
  const bin = (nom: string) => [path.join(home, '.local/bin', nom), `/usr/bin/${nom}`, `/usr/local/bin/${nom}`].find(existe) ?? '';
  const outilsMaison: OutilMaisonCatalogue[] = [
    { nom: 'design-ia', chemin: path.join(home, 'ai/design-ia/design.py') },
    { nom: 'voixoff', chemin: bin('voixoff') },
    { nom: 'motion (Remotion)', chemin: bin('motion') },
    { nom: 'pm2', chemin: bin('pm2') },
    { nom: 'chrome headless', chemin: bin('google-chrome') },
    { nom: 'eq', chemin: bin('eq') },
  ].map(o => ({ ...o, present: Boolean(o.chemin) && existe(o.chemin) }));
  return {
    machine: 'srv', disponible: true,
    clis: { claude: Boolean(bin('claude')), codex: Boolean(bin('codex')), grok: Boolean(bin('grok')) },
    plugins, outilsClaude: OUTILS_CLAUDE, outilsMaison,
  };
}

let memo: { t: number; c: Catalogue } | null = null;

/** Catalogue d'une machine. Seul srv (la machine du hub) est inventorié ici ; les autres le seront par leur relais. */
export function catalogue(machine: string): Catalogue {
  if (machine !== 'srv') {
    return {
      machine, disponible: false, raison: 'Inventaire fourni par le relais de cette machine (pas encore branché).',
      clis: { claude: false, codex: false, grok: false }, plugins: [], outilsClaude: OUTILS_CLAUDE, outilsMaison: [],
    };
  }
  if (!memo || Date.now() - memo.t > 60_000) memo = { t: Date.now(), c: inventaireLocal() };
  return memo.c;
}
