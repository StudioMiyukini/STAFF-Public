/*
 * @id     cmscore.scripts_gen_docs
 * @do     fournir_gen_docs
 * @role   orchestration
 * @layer  infra
 * @human  module — module « gen-docs ».
 */
/* Genere docs/03-capacites.md a partir du registre `shared/capabilities.ts`.
 *
 * La reference des capacites doit refleter le code, pas une copie manuelle qui
 * derive au premier module ajoute. Ce script la reconstruit :
 *
 *   npm run docs:gen
 *
 * A relancer apres toute modification du registre. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CAPABILITY_GROUPS, CORE_CAPABILITIES, FEATURES, PROFILES, ROLES, ROLE_PERMISSIONS,
  flagsForProfile,
} from '../shared/capabilities';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs', '03-capacites.md');

const codeList = (a: string[]) => (a.length ? a.map(x => `\`${x}\``).join(' · ') : '—');

const L: string[] = [];
const w = (line = '') => L.push(line);

w('# 03 — Capacités');
w();
w('> **Document généré** par `npm run docs:gen` depuis [`shared/capabilities.ts`](../shared/capabilities.ts).');
w('> Ne le modifiez pas à la main : éditez le registre, puis régénérez.');
w();
w('Le socle distingue deux niveaux :');
w();
w('- le **noyau**, toujours actif, jamais désactivable ;');
w('- les **modules**, que chaque projet allume ou éteint depuis `/admin/features`.');
w();
w(`Au total : **${CORE_CAPABILITIES.length} capacités de noyau** et **${FEATURES.length} modules**, `);
w(`répartis en ${CAPABILITY_GROUPS.length} groupes fonctionnels.`);
w();

// ===== Tableau de synthèse =====
w('## Synthèse');
w();
w('| Module | Clé | Groupe | Par défaut | Dépend de |');
w('| --- | --- | --- | --- | --- |');
for (const f of FEATURES) {
  const group = CAPABILITY_GROUPS.find(g => g.key === f.group)?.label ?? f.group;
  w(`| ${f.icon} ${f.label} | \`${f.key}\` | ${group} | ${f.default ? 'activé' : 'éteint'} | ${codeList(f.requires ?? [])} |`);
}
w();

// ===== Noyau =====
w('## Le noyau');
w();
w('Présent dans **tout** projet dérivé, sans condition ni réglage.');
w();
for (const group of CAPABILITY_GROUPS) {
  const items = CORE_CAPABILITIES.filter(c => c.group === group.key);
  if (!items.length) continue;
  w(`### ${group.label}`);
  w();
  for (const c of items) {
    w(`#### ${c.icon} ${c.label}`);
    w();
    w(c.description);
    w();
    w(`| | |`);
    w(`| --- | --- |`);
    w(`| Administration | ${codeList(c.adminRoutes)} |`);
    w(`| API | ${codeList(c.api)} |`);
    w(`| Tables | ${codeList(c.tables)} |`);
    w();
  }
}

// ===== Modules =====
w('## Les modules');
w();
w('Chaque module s\'active depuis `/admin/features`. **Éteint, il disparaît** du site');
w('public, de l\'API (réponse 404) et de la navigation d\'administration — sans qu\'aucune');
w('donnée ne soit supprimée.');
w();
for (const group of CAPABILITY_GROUPS) {
  const items = FEATURES.filter(f => f.group === group.key);
  if (!items.length) continue;
  w(`### ${group.label}`);
  w();
  w(`*${group.description}*`);
  w();
  for (const f of items) {
    w(`#### ${f.icon} ${f.label} — \`${f.key}\``);
    w();
    w(f.description);
    w();
    w(`| | |`);
    w(`| --- | --- |`);
    w(`| État par défaut | ${f.default ? '**activé**' : 'éteint'} |`);
    if (f.requires?.length) w(`| Dépend de | ${codeList(f.requires)} — éteint automatiquement si absent |`);
    w(`| Routes publiques | ${codeList(f.publicRoutes)} |`);
    w(`| Administration | ${codeList(f.adminRoutes)} |`);
    w(`| API | ${codeList(f.api)} |`);
    w(`| Tables | ${codeList(f.tables)} |`);
    const profs = PROFILES.filter(p => flagsForProfile(p.key)[f.key]).map(p => p.label);
    w(`| Profils l'activant | ${profs.length ? profs.join(', ') : 'aucun'} |`);
    w();
  }
}

// ===== Dépendances =====
const withDeps = FEATURES.filter(f => f.requires?.length);
if (withDeps.length) {
  w('## Dépendances entre modules');
  w();
  w('Un module dont une dépendance est éteinte est **éteint de fait**, quelle que soit');
  w('la valeur enregistrée. Cette clôture est appliquée par `resolveFlags()`, côté serveur');
  w('comme côté client : impossible d\'obtenir un état incohérent.');
  w();
  for (const f of withDeps) w(`- \`${f.key}\` nécessite ${codeList(f.requires!)}`);
  w();
}

// ===== Profils =====
w('## Profils');
w();
w('Un profil est un **preset de modules** : le point de départ d\'un projet. Il se');
w('déclare dans le manifeste, s\'applique au scaffolding, et peut être rejoué depuis');
w('`/admin/features`. Voir [04 — Profils & manifeste](04-profils-et-manifeste.md).');
w();
for (const p of PROFILES) {
  const flags = flagsForProfile(p.key);
  const on = FEATURES.filter(f => flags[f.key]);
  w(`### ${p.label} — \`${p.key}\``);
  w();
  w(p.description);
  w();
  w(`**${on.length} module(s)** : ${on.length ? on.map(f => `\`${f.key}\``).join(' · ') : '—'}`);
  if (p.access?.membersOnly) w('\n> Ce profil active l\'**espace membres** : seul l\'accueil reste public.');
  if (p.access?.sitePrivate) w('\n> Ce profil active le **site privé** (mot de passe partagé).');
  w();
}

// ===== Rôles =====
w('## Rôles et permissions');
w();
w('Les rôles sont appliqués **côté serveur** par `requirePermission()`. Le front se');
w('contente de masquer ce que le serveur refuserait de toute façon.');
w();
w('| Rôle | Description |');
w('| --- | --- |');
for (const r of ROLES) w(`| **${r.label}** (\`${r.key}\`) | ${r.description} |`);
w();

const allPerms = [...new Set(Object.values(ROLE_PERMISSIONS).flat())];
w('| Permission | ' + ROLES.map(r => r.label).join(' | ') + ' |');
w('| --- | ' + ROLES.map(() => '---').join(' | ') + ' |');
for (const perm of allPerms) {
  w(`| \`${perm}\` | ` + ROLES.map(r => (ROLE_PERMISSIONS[r.key].includes(perm) ? '✅' : '—')).join(' | ') + ' |');
}
w();
w('> Le module `users` doit être actif pour que les rôles s\'appliquent. Éteint, le');
w('> site est mono-compte et ce compte dispose de tous les droits — un projet à un seul');
w('> administrateur n\'a pas à subir un rôle hérité d\'une configuration passée.');
w();
w('Un rôle **absent ou inconnu n\'accorde rien**, pas même la lecture : une valeur');
w('corrompue en base ferme l\'accès au lieu de retomber sur un rôle par défaut.');
w();

fs.writeFileSync(OUT, L.join('\n'), 'utf8');
console.log(`✓ ${path.relative(ROOT, OUT)} régénéré (${CORE_CAPABILITIES.length} capacités de noyau, ${FEATURES.length} modules, ${PROFILES.length} profils).`);
