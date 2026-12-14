/*
 * @id     staff.shared.arbre.tests
 * @do     tester_arborescence_des_sessions
 * @role   test
 * @layer  test
 * @human  Staff : essais de l'arbre des sessions — chef déduit ou forcé, groupes par rôle, parent et rang forcés, cycles ignorés, anciennes sessions renouvelées, hors équipe.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { arbreEquipe, baseRenouvelee, chefArbre, compterSessions, type MembreArbre, type Noeud } from './arbre';

const m = (id: number, nom: string, profil_id: string | null, p: Partial<MembreArbre> = {}): MembreArbre => ({ id, nom, profil_id, equipe: 'demo', ...p });
/** Rendu compact : « chef(production(lead(dev)), qualite(test)) ». */
const rendu = (n: Noeud): string => {
  const nom = n.type === 'session' ? n.nom + (n.anciennes.length ? `[${n.anciennes.length}]` : '') : n.groupe;
  return n.enfants.length ? `${nom}(${n.enfants.map(rendu).join(', ')})` : nom;
};
const equipe: MembreArbre[] = [
  m(5, 'p-test', 'testeur'), m(1, 'p-chef', 'chef-projet'), m(2, 'p-lead', 'lead-dev'), m(3, 'p-design', 'designer'),
  m(4, 'p-cm', 'community-manager'), m(6, 'p-curateur', 'curateur-memoire'), m(7, 'p-audit', 'auditeur'),
];

test('arbre : chef-projet en tête, rôles groupés dans l’ordre production, qualité, communication, autres', () => {
  const a = arbreEquipe('demo', equipe);
  assert.equal(a.chef, 1);
  assert.equal(a.noeuds.map(rendu).join(' | '), 'p-chef(production(p-lead, p-design), qualite(p-test, p-audit), communication(p-cm), autres(p-curateur))');
  assert.equal(compterSessions(a.noeuds[0]), 7);
});

test('arbre : superviseur déclaré, rang « chef » forcé, sans chef', () => {
  assert.equal(chefArbre(equipe, 'p-lead')?.nom, 'p-lead');
  assert.equal(chefArbre(equipe, 'inconnu')?.nom, 'p-chef');
  assert.equal(chefArbre([...equipe, m(9, 'p-boss', null, { rang: 'chef' })], 'p-lead')?.nom, 'p-boss');
  const sans = arbreEquipe('demo', equipe.filter((x) => x.profil_id !== 'chef-projet'));
  assert.equal(sans.chef, null);
  assert.deepEqual(sans.noeuds.map((n) => (n.type === 'groupe' ? n.groupe : n.nom)), ['production', 'qualite', 'communication', 'autres']);
});

test('arbre : parent forcé (sous le lead), rang forcé, parent invalide ou en cycle ignoré', () => {
  const l = [...equipe, m(8, 'p-dev', 'developpeur', { parent: 'p-lead' }), m(9, 'p-red', 'redacteur', { rang: 'qualite' }), m(10, 'p-x', null, { parent: 'absent' }), m(11, 'p-soi', 'testeur', { parent: 'p-soi' })];
  const r = rendu(arbreEquipe('demo', l).noeuds[0]);
  assert.match(r, /production\(p-lead\(p-dev\), p-design\)/);
  assert.match(r, /qualite\(p-test, p-audit, p-red, p-soi\)/);
  assert.match(r, /autres\(p-curateur, p-x\)/);
  // Cycle a → b → a : les deux retombent dans leur groupe.
  const c = arbreEquipe('demo', [m(1, 'c', 'chef-projet'), m(2, 'a', 'developpeur', { parent: 'b' }), m(3, 'b', 'developpeur', { parent: 'a' })]);
  assert.equal(rendu(c.noeuds[0]), 'c(production(a, b))');
  // Rattaché directement au chef.
  assert.equal(rendu(arbreEquipe('demo', [m(1, 'c', 'chef-projet'), m(2, 'adj', 'redacteur', { parent: 'c' })]).noeuds[0]), 'c(adj)');
});

test('arbre : anciennes sessions renouvelées rattachées à leur suivante, orphelines écartées', () => {
  assert.equal(baseRenouvelee('p-lead-avant-202611301015'), 'p-lead');
  assert.equal(baseRenouvelee('p-lead-avant-hier'), null);
  const a = arbreEquipe('demo', equipe, null, [{ id: 40, nom: 'p-lead-avant-202611300900' }, { id: 41, nom: 'p-lead-avant-202611301000' }, { id: 42, nom: 'disparue-avant-202611300900' }]);
  const lead = (a.noeuds[0].enfants[0] as any).enfants[0];
  assert.equal(lead.nom, 'p-lead');
  assert.deepEqual(lead.anciennes, [41, 40]); // la plus récente d'abord
  assert.doesNotMatch(JSON.stringify(a), /42/);
});

test('arbre : hors équipe à plat ; clés uniques et stables', () => {
  const h = arbreEquipe(null, [m(3, 'z', 'developpeur', { equipe: null }), m(1, 'y', 'chef-projet', { equipe: null })]);
  assert.equal(h.chef, null);
  assert.deepEqual(h.noeuds.map(rendu), ['y', 'z']);
  const cles: string[] = [];
  const parcours = (n: Noeud) => { cles.push(n.cle); n.enfants.forEach(parcours); };
  arbreEquipe('demo', equipe).noeuds.forEach(parcours);
  assert.equal(new Set(cles).size, cles.length);
  assert.ok(cles.includes('demo/g:qualite') && cles.includes('demo/s:p-lead'));
});

test('arbre : chef renouvelé (deux sessions du même nom) — l’id le plus grand gagne, ni cycle ni récursion infinie', () => {
  const a = arbreEquipe('demo', [m(1, 'c', 'chef-projet'), m(2, 'dev', 'developpeur', { parent: 'c' }), m(9, 'c', 'chef-projet'), m(3, 'test', 'testeur')]);
  assert.equal(a.chef, 9);
  assert.equal(a.noeuds.length, 1);
  // Parcours borné : un cycle ferait déborder la profondeur.
  const ids: number[] = [];
  const parcours = (n: Noeud, prof: number) => { assert.ok(prof < 20, 'profondeur bornée'); if (n.type === 'session') ids.push(n.id); n.enfants.forEach((e) => parcours(e, prof + 1)); };
  a.noeuds.forEach((n) => parcours(n, 0));
  assert.deepEqual(ids.sort((x, y) => x - y), [2, 3, 9]);
  assert.equal(rendu(a.noeuds[0]), 'c(dev, qualite(test))');
});
