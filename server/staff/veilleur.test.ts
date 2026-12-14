/*
 * @id     staff.veilleur.tests
 * @do     tester_detection_graduation_veilleur
 * @role   test
 * @layer  test
 * @human  Staff : essais du veilleur — détection (cas de la répétition rep2), graduation relance → digest → humain, dédoublonnage par clé d'état, nuit et quota (report), battement ; renouvellement automatique (déclencheurs, objectifs, garde-fous, attente progressive, plafonds) ; guet d'équipe, sitrep, mode nuit.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  attenteProgressive, deciderRenouvellement, normaliserRenouvellement, politiqueRenouvellement, RENOUV_DEFAUT, tachesPourRenouvellement,
  type ContexteRenouv, type SessionRenouv,
  attendueDans, detecter, normaliserVeille, planifier, reglagesVeille, signatureEquipe, texteBattement, texteDigest,
  type Anomalie, type ContextePlan, type Fait, type Joignable, type SessionVue, type TacheVue,
} from './veilleur';

const MIN = 60_000;
const T0 = Date.UTC(2026, 11, 4, 9, 0);
const actif = reglagesVeille(null, null, true);

function session(nom: string, p: Partial<SessionVue> = {}): SessionVue {
  return { nom, etat: 'attente', vivante: true, occupe: false, dort: false, manuel: false, budget_depasse: false, activite: T0, en_file: 0, plus_vieux_en_file: null, reglages: actif, ...p };
}
function tache(id: number, p: Partial<TacheVue> = {}): TacheVue {
  return { id, titre: `tâche ${id}`, etat: 'en_cours', assigne: null, createur: 'rep2-chef', attend: null, bloquee_le: null, maj_le: T0, ...p };
}
function ctx(sessions: SessionVue[], maintenant: number, p: Partial<ContextePlan> = {}): ContextePlan {
  const m = new Map(sessions.map((s) => [s.nom, s]));
  return {
    maintenant, chef: 'rep2-chef',
    joignable: (n): Joignable => { const s = m.get(n); return !s ? 'jamais' : s.dort ? 'plus_tard' : s.vivante && !s.budget_depasse ? 'oui' : 'jamais'; },
    reglages: (n) => m.get(n)?.reglages ?? actif, activite: (n) => m.get(n)?.activite ?? 0, ...p,
  };
}

/** Répétition rep2 : le lead attend les visuels du designer, qui s'est arrêté sans livrer. */
function rep2(maintenant: number, designer: Partial<SessionVue> = {}) {
  const sessions = [
    session('rep2-chef', { activite: maintenant - 2 * MIN }),
    session('rep2-lead', { activite: maintenant - 7 * MIN }),
    session('rep2-designer', { activite: maintenant - 9 * MIN, ...designer }),
  ];
  const taches = [
    tache(30, { titre: 'visuels du jeu', assigne: 'rep2-designer' }),
    tache(31, { titre: 'intégrer les visuels', assigne: 'rep2-lead', etat: 'bloquee', attend: 30, bloquee_le: maintenant - 7 * MIN }),
  ];
  return { sessions, taches };
}

test('réglages : actif par défaut seulement si l’équipe a un chef ; la session prime ; bornes', () => {
  assert.equal(reglagesVeille(null, null, false).actif, false);
  assert.equal(reglagesVeille({ actif: true }, null, false).actif, false, 'sans chef, pas de digest possible : inactif');
  assert.deepEqual(reglagesVeille(null, null, true), { actif: true, inactivite_min: 5, relance_min: 5, battement_min: 0, fige_min: 20, equipe_figee_min: 30, alerte_fait: true, sitrep_min: 0, nuit: null });
  assert.equal(reglagesVeille({ actif: true }, { actif: false }, true).actif, false);
  assert.equal(reglagesVeille({ inactivite_min: 10 }, { inactivite_min: 3 }, true).inactivite_min, 3);
  assert.deepEqual(normaliserVeille({ actif: true, inactivite_min: 0, relance_min: '7', battement_min: 2, inconnu: 1 }), { actif: true, inactivite_min: 5, relance_min: 7, battement_min: 5 });
  assert.equal(normaliserVeille(null), null);
  assert.throws(() => normaliserVeille('oui'));
});

test('tâche attendue lue dans le texte de blocage', () => {
  assert.equal(attendueDans('attend les visuels de T30', 31), 30);
  assert.equal(attendueDans('en attente : j’attends T30 du designer', 31), 30);
  assert.equal(attendueDans('T31 : il manque T29', 31), 29);
  assert.equal(attendueDans('rien à voir', 31), null);
});

test('rep2 : blocage du lead signalé avec l’état du designer, designer au repos avec sa tâche', () => {
  const t = T0 + 60 * MIN;
  const { sessions, taches } = rep2(t);
  const an = detecter(sessions, taches, t);
  const bloc = an.find((a) => a.type === 'bloquee')!;
  assert.equal(bloc.ligne, 'T31 rep2-lead bloqué 7 min (attend T30 rep2-designer, au repos depuis 9 min)');
  assert.equal(bloc.cible, 'rep2-designer', 'la relance va à celui dont on attend la tâche');
  assert.ok(bloc.relance!.length <= 200, 'relance d’une ligne, affichée en entier dans les oreilles');
  const inactif = an.find((a) => a.type === 'inactive')!;
  assert.equal(inactif.session, 'rep2-designer');
  assert.ok(!an.some((a) => a.type === 'inactive' && a.session === 'rep2-lead'), 'le lead attend légitimement : pas de relance pour inactivité');
});

test('graduation : relance, puis digest au chef, puis humain ; jamais deux fois le même niveau', () => {
  const t1 = T0 + 60 * MIN;
  const { sessions, taches } = rep2(t1);
  const an = detecter(sessions, taches, t1).filter((a) => a.type === 'bloquee');
  const faits = new Map<string, Fait>();
  // Trop tôt : seuil d'inactivité (5 min) non atteint pour un blocage de 3 min.
  const tot = detecter(rep2(t1).sessions, [taches[0], { ...taches[1], bloquee_le: t1 - 3 * MIN }], t1).filter((a) => a.type === 'bloquee');
  assert.equal(planifier(tot, faits, ctx(sessions, t1)).length, 0);

  const a1 = planifier(an, faits, ctx(sessions, t1));
  assert.deepEqual(a1.map((a) => [a.niveau, a.type, a.cible]), [[1, 'relance', 'rep2-designer']]);
  faits.set(an[0].cle, { niveau: 1, ts: t1 });
  assert.equal(planifier(an, faits, ctx(sessions, t1 + 2 * MIN)).length, 0, 'deuxième période pas encore écoulée');
  const a2 = planifier(an, faits, ctx(sessions, t1 + 5 * MIN));
  assert.deepEqual(a2.map((a) => [a.niveau, a.type, a.cible]), [[2, 'digest', 'rep2-chef']]);
  faits.set(an[0].cle, { niveau: 2, ts: t1 + 5 * MIN });
  const a3 = planifier(an, faits, ctx(sessions, t1 + 10 * MIN));
  assert.deepEqual(a3.map((a) => [a.niveau, a.type]), [[3, 'humain']]);
  faits.set(an[0].cle, { niveau: 3, ts: t1 + 10 * MIN });
  assert.equal(planifier(an, faits, ctx(sessions, t1 + 60 * MIN)).length, 0, 'dédoublonné : plus rien pour cet état');

  // Nouvel état (nouveau blocage plus tard) = nouvelle clé : le cycle peut recommencer.
  const nouveau = detecter(sessions, [taches[0], { ...taches[1], bloquee_le: t1 + 30 * MIN }], t1 + 40 * MIN).find((a) => a.type === 'bloquee')!;
  assert.notEqual(nouveau.cle, an[0].cle);
});

test('inactivité : une activité après la relance repousse l’escalade', () => {
  const t1 = T0 + 60 * MIN;
  const { sessions, taches } = rep2(t1);
  const inactif = detecter(sessions, taches, t1).find((a) => a.type === 'inactive')!;
  const faits = new Map<string, Fait>([[inactif.cle, { niveau: 1, ts: t1 }]]);
  const actifPlusTard = sessions.map((s) => (s.nom === 'rep2-designer' ? { ...s, activite: t1 + 4 * MIN } : s));
  assert.equal(planifier([inactif], faits, ctx(actifPlusTard, t1 + 6 * MIN)).length, 0);
  assert.equal(planifier([inactif], faits, ctx(actifPlusTard, t1 + 9 * MIN))[0].type, 'digest');
});

test('inactivité : une session qui a répondu à la relance s’arrête au digest, une muette va jusqu’à l’humain', () => {
  const t1 = T0 + 60 * MIN;
  const { sessions, taches } = rep2(t1);
  const inactif = detecter(sessions, taches, t1).find((a) => a.type === 'inactive')!;
  const apresDigest = new Map<string, Fait>([[inactif.cle, { niveau: 2, ts: t1 + 10 * MIN, ts1: t1 }]]);
  const repondu = sessions.map((s) => (s.nom === 'rep2-designer' ? { ...s, activite: t1 + 2 * MIN } : s));
  assert.equal(planifier([inactif], apresDigest, ctx(repondu, t1 + 30 * MIN)).length, 0);
  assert.equal(planifier([inactif], apresDigest, ctx(sessions, t1 + 30 * MIN))[0].type, 'humain');
});

test('nuit et quota : rien n’est signalé ni envoyé à une session qui dort ; report sans consommer de niveau', () => {
  const t = T0 + 60 * MIN;
  const { sessions, taches } = rep2(t, { dort: true });
  const an = detecter(sessions, taches, t);
  assert.ok(!an.some((a) => a.session === 'rep2-designer'), 'la dormeuse n’est pas « inactive »');
  const bloc = an.find((a) => a.type === 'bloquee')!;
  assert.equal(planifier([bloc], new Map(), ctx(sessions, t)).length, 0, 'relance reportée au réveil du designer');
  // Chef qui dort (nuit ou quota ≥ 90 %) : le digest attend, aucune notification humaine prématurée.
  const chefDort = rep2(t).sessions.map((s) => (s.nom === 'rep2-chef' ? { ...s, dort: true } : s));
  const b2 = detecter(chefDort, taches, t).find((a) => a.type === 'bloquee')!;
  assert.equal(planifier([b2], new Map([[b2.cle, { niveau: 1, ts: t - 10 * MIN }]]), ctx(chefDort, t)).length, 0);
  // Veille coupée pour la session : rien.
  const coupe = rep2(t).sessions.map((s) => ({ ...s, reglages: { ...actif, actif: false } }));
  assert.equal(detecter(coupe, taches, t).length, 0);
});

test('cible injoignable (arrêtée) : pas de réveil, digest au chef directement ; chef concerné : humain', () => {
  const t = T0 + 60 * MIN;
  const { sessions, taches } = rep2(t, { vivante: false, etat: 'pause' });
  const bloc = detecter(sessions, taches, t).find((a) => a.type === 'bloquee')!;
  const a = planifier([bloc], new Map(), ctx(sessions, t));
  assert.deepEqual(a.map((x) => [x.niveau, x.type, x.cible]), [[2, 'digest', 'rep2-chef']]);
  // Le chef lui-même au repos avec une tâche : digest inutile, humain.
  const s2 = [session('rep2-chef', { activite: t - 20 * MIN })];
  const inactifChef = detecter(s2, [tache(40, { assigne: 'rep2-chef', createur: 'humain' })], t)[0];
  const f = new Map<string, Fait>([[inactifChef.cle, { niveau: 1, ts: t - 10 * MIN }]]);
  assert.deepEqual(planifier([inactifChef], f, ctx(s2, t)).map((x) => [x.niveau, x.type]), [[3, 'humain']]);
});

test('messages restés en file : nouvel essai de livraison, sans nouveau texte', () => {
  const t = T0 + 60 * MIN;
  const s = [session('rep2-chef'), session('rep2-lead', { en_file: 2, plus_vieux_en_file: { id: 318, depuis: t - 6 * MIN } })];
  const an = detecter(s, [], t);
  assert.equal(an[0].type, 'file');
  const a = planifier(an, new Map(), ctx(s, t));
  assert.deepEqual(a.map((x) => [x.type, x.cible, x.texte]), [['relivrer', 'rep2-lead', '']]);
  // Occupée : ses messages attendent la fin du tour, ce n'est pas une anomalie.
  assert.equal(detecter([{ ...s[1], occupe: true, activite: t - MIN }], [], t).length, 0);
});

test('session en erreur avec du travail : digest au chef', () => {
  const t = T0 + 60 * MIN;
  const s = [session('rep2-chef'), session('rep2-testeur', { vivante: false, etat: 'erreur', activite: t - 8 * MIN })];
  const an = detecter(s, [tache(33, { assigne: 'rep2-testeur' })], t);
  assert.equal(an[0].type, 'arret');
  assert.equal(planifier(an, new Map(), ctx(s, t))[0].type, 'digest');
  // En pause (décision humaine possible) : le veilleur n'y touche pas.
  assert.equal(detecter([{ ...s[1], etat: 'pause' }], [tache(33, { assigne: 'rep2-testeur' })], t).length, 0);
});

test('arrêt ou pause NON humain avec du travail : signalé ; arrêt humain : jamais', () => {
  const t = T0 + 60 * MIN;
  const base = session('rep2-testeur', { vivante: false, activite: t - 8 * MIN });
  const tt = [tache(33, { assigne: 'rep2-testeur' })];
  for (const [etat, origine] of [['pause', 'plafond'], ['arretee', 'rotation'], ['pause', 'processus'], ['arretee', 'renouvellement']] as const) {
    const an = detecter([{ ...base, etat, arret_origine: origine }], tt, t);
    assert.equal(an.length, 1, `${etat}/${origine}`);
    assert.equal(an[0].type, 'arret');
    assert.match(an[0].ligne, new RegExp(origine));
  }
  assert.equal(detecter([{ ...base, etat: 'arretee', arret_origine: 'humain' }], tt, t).length, 0);
  assert.equal(detecter([{ ...base, etat: 'pause', arret_origine: null }], tt, t).length, 0);
  // Sans travail ouvert : rien.
  assert.equal(detecter([{ ...base, etat: 'pause', arret_origine: 'plafond' }], [], t).length, 0);
});

test('dépendance levée : la personne qui attend est prévenue une fois, sans escalade', () => {
  const t = T0 + 60 * MIN;
  const { sessions } = rep2(t);
  const taches = [tache(30, { assigne: 'rep2-designer', etat: 'faite', maj_le: t - MIN }), tache(31, { assigne: 'rep2-lead', etat: 'bloquee', attend: 30, bloquee_le: t - 20 * MIN })];
  const an = detecter(sessions, taches, t);
  assert.deepEqual(an.map((a) => a.type), ['dependance']);
  const a = planifier(an, new Map(), ctx(sessions, t));
  assert.equal(a[0].cible, 'rep2-lead');
  assert.match(a[0].texte, /T30 \(rep2-designer\) est faite : ta T31 peut reprendre/);
  assert.equal(planifier(an, new Map([[an[0].cle, { niveau: 1, ts: t }]]), ctx(sessions, t + 60 * MIN)).length, 0);
});

test('digest compact et battement seulement si l’état a changé', () => {
  const d = texteDigest('rep-studio', ['T31 rep2-lead bloqué 7 min (attend T30 rep2-designer, au repos depuis 9 min)']);
  assert.equal(d.split('\n').length, 3);
  const avant = signatureEquipe([{ id: 30, etat: 'en_cours' }, { id: 31, etat: 'bloquee' }], 1);
  assert.equal(texteBattement(avant, signatureEquipe([{ id: 31, etat: 'bloquee' }, { id: 30, etat: 'en_cours' }], 1), {}, 15), null);
  const apres = signatureEquipe([{ id: 30, etat: 'faite' }, { id: 31, etat: 'bloquee' }, { id: 32, etat: 'a_faire' }], 3);
  assert.equal(texteBattement(avant, apres, { T30: 'rep2-designer', T32: 'rep2-testeur' }, 15),
    '[veilleur] point 15 min : T30 faite rep2-designer ; T32 nouvelle rep2-testeur ; 2 fichier(s) montré(s). Ouvertes : 2.');
});

test('aucune anomalie dans une équipe qui avance', () => {
  const t = T0 + 60 * MIN;
  const s = [session('rep2-chef', { activite: t - MIN }), session('rep2-lead', { occupe: true, activite: t - 10 * MIN })];
  const an: Anomalie[] = detecter(s, [tache(31, { assigne: 'rep2-lead' })], t);
  assert.equal(an.length, 0);
});

// ───────────────────────── Renouvellement automatique ─────────────────────────
const POL = politiqueRenouvellement({ actif: true }, null);
function sr(p: Partial<SessionRenouv> = {}): SessionRenouv {
  return { nom: 'rep-lead', etat: 'budget', vivante: false, occupe: false, nuit: false, message_nomme: false, contexte_sature: false,
    depuis: T0 - 30 * MIN, taches_ouvertes: [12], renouvellements: [], politique: POL, ...p };
}
const cr = (p: Partial<ContexteRenouv> = {}): ContexteRenouv => ({ maintenant: T0, manuel: false, quota_pct: 40, tokens_equipe: 100_000, ...p });

test('renouvellement : politique inactive par défaut, défauts proposés', () => {
  const p = politiqueRenouvellement(null, null);
  assert.equal(p.actif, false);
  assert.equal(p.max_par_jour, 3);
  assert.equal(p.plafond_tokens_equipe, RENOUV_DEFAUT.plafond_tokens_equipe);
  assert.deepEqual(deciderRenouvellement(sr({ politique: p }), cr()), { renouveler: false, raison: 'politique inactive' });
  // La session active seule ; elle ne relève pas le plafond de l'équipe.
  const q = politiqueRenouvellement({ plafond_tokens_equipe: 1_000_000 }, { actif: true, plafond_tokens_equipe: 9e9 } as any);
  assert.equal(q.actif, true);
  assert.equal(q.plafond_tokens_equipe, 1_000_000);
});

test('renouvellement : déclencheurs budget, erreur, contexte saturé ; pas de pause ni d’arrêt humain', () => {
  const d = deciderRenouvellement(sr({ etat: 'budget' }), cr());
  assert.equal(d.renouveler, true);
  assert.ok(d.renouveler && d.declencheur === 'budget' && /T12/.test(d.note) && /1\/3/.test(d.motif));
  assert.equal((deciderRenouvellement(sr({ etat: 'erreur' }), cr()) as any).declencheur, 'erreur');
  assert.equal((deciderRenouvellement(sr({ etat: 'attente', vivante: true, contexte_sature: true }), cr()) as any).declencheur, 'contexte');
  // Au travail avec un contexte saturé : on attend la fin du tour.
  assert.equal(deciderRenouvellement(sr({ etat: 'au_travail', vivante: true, occupe: true, contexte_sature: true }), cr()).renouveler, false);
  for (const etat of ['pause', 'arretee', 'limite_usage', 'creee']) assert.equal(deciderRenouvellement(sr({ etat }), cr()).renouveler, false, etat);
  // Vivante sans saturation : rien.
  assert.equal(deciderRenouvellement(sr({ etat: 'attente', vivante: true }), cr()).renouveler, false);
});

test('renouvellement : objectifs atteints = pas de renouvellement ; objectif non coché suffit', () => {
  assert.match((deciderRenouvellement(sr({ taches_ouvertes: [] }), cr()) as any).raison, /objectifs atteints/);
  const avecObj = politiqueRenouvellement(normaliserRenouvellement({ actif: true, objectifs: [{ id: 'v1', texte: 'V1 jouable', fait: false }, 'Post de 8 h'] }), null);
  const d = deciderRenouvellement(sr({ taches_ouvertes: [], politique: avecObj }), cr());
  assert.ok(d.renouveler && /2 objectif/.test(d.motif) && /V1 jouable/.test(d.note));
  const coches = politiqueRenouvellement({ actif: true, objectifs: [{ id: 'v1', texte: 'V1', fait: true }] }, null);
  assert.equal(deciderRenouvellement(sr({ taches_ouvertes: [], politique: coches }), cr()).renouveler, false);
  // Objectifs de l'équipe puis de la session.
  const fusion = politiqueRenouvellement({ actif: true, objectifs: [{ id: 'a', texte: 'A', fait: false }] }, { objectifs: [{ id: 'b', texte: 'B', fait: true }] });
  assert.deepEqual(fusion.objectifs.map((o) => o.id), ['a', 'b']);
});

test('renouvellement : garde-fous quota, mode manuel, nuit (sauf message nommé), plafond d’équipe', () => {
  assert.match((deciderRenouvellement(sr(), cr({ manuel: true })) as any).raison, /manuel/);
  assert.match((deciderRenouvellement(sr(), cr({ quota_pct: 90 })) as any).raison, /quota/);
  assert.equal(deciderRenouvellement(sr(), cr({ quota_pct: 89 })).renouveler, true);
  assert.match((deciderRenouvellement(sr({ nuit: true }), cr()) as any).raison, /nuit/);
  assert.equal(deciderRenouvellement(sr({ nuit: true, message_nomme: true }), cr()).renouveler, true);
  assert.match((deciderRenouvellement(sr(), cr({ tokens_equipe: 4_000_000 })) as any).raison, /plafond/);
  assert.equal(deciderRenouvellement(sr(), cr({ tokens_equipe: 3_999_999 })).renouveler, true);
  // M3 : « sans plafond » (0) stocké avant la règle → défaut, jamais illimité ; refusé à la saisie si la politique est active.
  const sansPlafond = politiqueRenouvellement({ actif: true, plafond_tokens_equipe: 0 }, null);
  assert.equal(sansPlafond.plafond_tokens_equipe, RENOUV_DEFAUT.plafond_tokens_equipe);
  assert.equal(deciderRenouvellement(sr({ politique: sansPlafond }), cr({ tokens_equipe: 9e9 })).renouveler, false);
  assert.throws(() => normaliserRenouvellement({ actif: true, plafond_tokens_equipe: 0 }), /plafond/);
  assert.equal(normaliserRenouvellement({ actif: false, plafond_tokens_equipe: 0 })?.plafond_tokens_equipe, 0);
});

test('M3 : tâches que la session s’est assignées elle-même ignorées ; erreur répétée ralentie puis arrêtée', () => {
  const m = tachesPourRenouvellement([{ id: 1, assigne: 'a', createur: 'a' }, { id: 2, assigne: 'a', createur: 'chef' }, { id: 3, assigne: null, createur: 'chef' }, { id: 4, assigne: 'b', createur: 'humain' }]);
  assert.deepEqual([...m], [['a', [2]], ['b', [4]]]);
  const err = (n: number, il_y_a: number) => sr({ etat: 'erreur', renouvellements: [T0 - il_y_a * MIN], renouvellements_erreur: n });
  assert.match((deciderRenouvellement(err(1, 15), cr()) as any).raison, /erreur répétée : attente de 30 min/);
  assert.equal(deciderRenouvellement(err(1, 31), cr()).renouveler, true);
  assert.match((deciderRenouvellement(sr({ etat: 'erreur', renouvellements: [T0 - 200 * MIN, T0 - 50 * MIN], renouvellements_erreur: 2 }), cr()) as any).raison, /attente de 60 min/);
  assert.match((deciderRenouvellement(sr({ etat: 'erreur', renouvellements: [T0 - 500 * MIN, T0 - 400 * MIN, T0 - 300 * MIN], renouvellements_erreur: 3, politique: politiqueRenouvellement({ actif: true, max_par_jour: 10 }, null) }), cr()) as any).raison, /erreurs répétées/);
  // Budget (pas erreur) : pas de ralentissement supplémentaire.
  assert.equal(deciderRenouvellement(sr({ renouvellements: [T0 - 15 * MIN], renouvellements_erreur: 2 }), cr()).renouveler, true);
});

test('renouvellement : délai de grâce, au plus N par 24 h, attente progressive', () => {
  assert.match((deciderRenouvellement(sr({ depuis: T0 - 2 * MIN }), cr()) as any).raison, /grâce/);
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => attenteProgressive(n, 10)), [0, 10, 20, 40, 80]);
  // Un renouvellement il y a 5 min : attente de 10 min.
  assert.match((deciderRenouvellement(sr({ renouvellements: [T0 - 5 * MIN] }), cr()) as any).raison, /attente progressive \(10 min/);
  assert.equal(deciderRenouvellement(sr({ renouvellements: [T0 - 11 * MIN] }), cr()).renouveler, true);
  // Deux renouvellements : attente de 20 min depuis le dernier.
  assert.match((deciderRenouvellement(sr({ renouvellements: [T0 - 60 * MIN, T0 - 15 * MIN] }), cr()) as any).raison, /20 min/);
  assert.equal(deciderRenouvellement(sr({ renouvellements: [T0 - 60 * MIN, T0 - 21 * MIN] }), cr()).renouveler, true);
  // Plafond journalier : 3 sur 24 h glissantes ; un renouvellement d'il y a 25 h ne compte plus.
  assert.match((deciderRenouvellement(sr({ renouvellements: [T0 - 300 * MIN, T0 - 200 * MIN, T0 - 100 * MIN] }), cr()) as any).raison, /max 3/);
  assert.equal(deciderRenouvellement(sr({ renouvellements: [T0 - 25 * 60 * MIN, T0 - 200 * MIN, T0 - 100 * MIN] }), cr()).renouveler, true);
  const zero = politiqueRenouvellement({ actif: true, max_par_jour: 0 }, null);
  assert.equal(deciderRenouvellement(sr({ politique: zero }), cr()).renouveler, false);
});

test('renouvellement : normalisation bornée et erreurs lisibles', () => {
  assert.equal(normaliserRenouvellement(null), null);
  assert.deepEqual(normaliserRenouvellement({ actif: true, max_par_jour: 99, attente_min: 0, inconnu: 1 }), { actif: true, max_par_jour: 3, attente_min: 10 });
  const o = normaliserRenouvellement({ objectifs: ['Écrire PLAN.md', { id: 'V 1!', texte: '  V1  jouable ', fait: true }, { texte: 'x', id: 'v1' }] })!.objectifs!;
  assert.deepEqual(o.map((x) => x.id), ['o1', 'v1', 'v1-3']);
  assert.equal(o[1].texte, 'V1 jouable');
  assert.throws(() => normaliserRenouvellement([1]), /objet/);
  assert.throws(() => normaliserRenouvellement({ objectifs: [{ texte: '' }] }), /texte vide/);
});

test('tour figé : au travail sans événement depuis 20 min → relance, puis interruption, puis humain ; une activité remet à zéro', () => {
  const t = T0 + 60 * MIN;
  const ok = session('dev', { occupe: true, etat: 'au_travail', activite: t - 19 * MIN });
  assert.ok(!detecter([ok], [], t).some((a) => a.type === 'fige'), '19 min : pas encore figé');
  assert.ok(!detecter([session('dev', { occupe: true, etat: 'permission', activite: t - 60 * MIN })], [], t).some((a) => a.type === 'fige'), 'attente de permission : pas figé');
  const s = session('dev', { occupe: true, etat: 'au_travail', activite: t - 20 * MIN });
  const an = detecter([s], [], t).filter((a) => a.type === 'fige');
  assert.equal(an.length, 1);
  const faits = new Map<string, Fait>();
  const sessions = [s, session('rep2-chef')];
  assert.deepEqual(planifier(an, faits, ctx(sessions, t)).map((a) => [a.niveau, a.type, a.cible]), [[1, 'relance', 'dev']]);
  faits.set(an[0].cle, { niveau: 1, ts: t });
  assert.equal(planifier(an, faits, ctx(sessions, t + 2 * MIN)).length, 0, 'attente de relance_min');
  assert.deepEqual(planifier(an, faits, ctx(sessions, t + 5 * MIN)).map((a) => [a.niveau, a.type, a.cible]), [[2, 'interrompre', 'dev']]);
  faits.set(an[0].cle, { niveau: 2, ts: t + 5 * MIN });
  assert.deepEqual(planifier(an, faits, ctx(sessions, t + 10 * MIN)).map((a) => [a.niveau, a.type]), [[3, 'humain']]);
  // Activité : nouvelle clé.
  const apres = detecter([{ ...s, activite: t + 1 * MIN }], [], t + 22 * MIN).find((a) => a.type === 'fige')!;
  assert.notEqual(apres.cle, an[0].cle);
  // Seuil réglable.
  assert.equal(normaliserVeille({ fige_min: 2 })!.fige_min, 20, 'borne basse : défaut');
  assert.equal(reglagesVeille({ fige_min: 45 }, null, true).fige_min, 45);
  const r10 = reglagesVeille(null, { fige_min: 10 }, true);
  assert.ok(detecter([{ ...s, activite: t - 10 * MIN, reglages: r10 }], [], t).some((a) => a.type === 'fige'));
});

// ───────── ST-4 : guet d'équipe et sitrep ; ST-6 : mode nuit ─────────
import { appliquerNuit, guetEquipe, normaliserNuitVeille, notificationPermise, nuitActive, texteSitrep, NUIT_DEFAUT } from './veilleur';

test('ST-6 : veille.nuit normalisée, plage qui passe minuit, délais multipliés', () => {
  const r = normaliserVeille({ nuit: { debut: '00:00', fin: '06:00', facteur: 2, push: 'critique' }, sitrep_min: 60, equipe_figee_min: 30 })!;
  assert.deepEqual(r.nuit, { debut: '00:00', fin: '06:00', facteur: 2, push: 'critique' });
  assert.equal(r.sitrep_min, 60);
  assert.deepEqual(normaliserVeille({ nuit: true })!.nuit, NUIT_DEFAUT);
  assert.equal(normaliserVeille({ nuit: null })!.nuit, null);
  assert.equal(normaliserVeille({ sitrep_min: 5 })!.sitrep_min, 15);
  assert.throws(() => normaliserVeille({ nuit: { debut: '25:00' } }));
  assert.throws(() => normaliserVeille({ nuit: { push: 'parfois' } }));
  assert.equal(normaliserNuitVeille({ facteur: 99 })!.facteur, 10);
  const n = r.nuit!;
  assert.ok(nuitActive(n, '00:00') && nuitActive(n, '05:59'));
  assert.ok(!nuitActive(n, '06:00') && !nuitActive(n, '23:59'));
  assert.ok(nuitActive({ ...n, debut: '23:00', fin: '07:00' }, '23:30'));
  const e = reglagesVeille(r, null, true);
  assert.equal(e.nuit?.facteur, 2);
  const x = appliquerNuit({ ...e, inactivite_min: 10, relance_min: 10 }, 2);
  assert.deepEqual([x.inactivite_min, x.relance_min, x.fige_min, x.equipe_figee_min], [20, 20, 40, 60]);
});

test('ST-6 : la nuit, notification seulement si critique', () => {
  const n = normaliserNuitVeille({ push: 'critique' })!;
  assert.ok(notificationPermise('inactive', n, false), 'le jour : tout part');
  assert.ok(!notificationPermise('inactive', n, true));
  assert.ok(!notificationPermise('bloquee', n, true));
  assert.ok(notificationPermise('arret', n, true) && notificationPermise('fige', n, true) && notificationPermise('equipe_figee', n, true));
  assert.ok(!notificationPermise('arret', { ...n, push: 'aucun' }, true));
  assert.ok(notificationPermise('inactive', { ...n, push: 'tout' }, true));
  assert.ok(notificationPermise('inactive', null, true), 'sans mode nuit : tout part');
});

test('ST-6 : la nuit, le veilleur relance plus tard (délais ×2)', () => {
  const r = appliquerNuit(reglagesVeille({ actif: true, inactivite_min: 10, relance_min: 10 }, null, true), 2);
  const s = [session('rep2-chef', { reglages: r }), session('a', { activite: T0, reglages: r })];
  const t = [tache(1, { assigne: 'a', createur: 'rep2-chef' })];
  const an = detecter(s, t, T0 + 15 * MIN);
  assert.equal(an.length, 1);
  assert.equal(planifier(an, new Map(), ctx(s, T0 + 15 * MIN)).length, 0, '15 min < 20 min la nuit');
  assert.equal(planifier(an, new Map(), ctx(s, T0 + 21 * MIN)).length, 1);
});

test('ST-4 : guet « tout est fait » et « figée », dédoublonnés par clé', () => {
  const r = reglagesVeille({ actif: true, equipe_figee_min: 30 }, null, true);
  const s = [session('p-chef', { activite: T0 }), session('p-dev', { activite: T0 - 10 * MIN })];
  // Tout fait, personne au travail.
  const faites = [tache(1, { assigne: 'p-dev', etat: 'faite' }), tache(2, { assigne: 'p-chef', etat: 'faite' })];
  const f = guetEquipe('p', s, faites, T0 + MIN, r)!;
  assert.equal(f.type, 'equipe_fait');
  assert.equal(f.cle, 'equipe_fait:p:T2:2');
  assert.equal(guetEquipe('p', s, faites, T0 + 9 * MIN, r)!.cle, f.cle, 'même état, même clé');
  assert.equal(guetEquipe('p', [session('p-chef', { occupe: true }), s[1]], faites, T0, r), null, 'quelqu’un travaille : rien');
  assert.equal(guetEquipe('p', s, faites, T0, { ...r, alerte_fait: false }), null);
  assert.equal(guetEquipe('p', s, [], T0, r), null, 'aucune tâche : rien');
  // Figée : tâches ouvertes, personne au travail, aucune activité depuis 30 min.
  const ouv = [tache(3, { assigne: 'p-dev' }), tache(4, { assigne: 'p-chef', etat: 'bloquee' })];
  assert.equal(guetEquipe('p', s, ouv, T0 + 29 * MIN, r), null);
  const g = guetEquipe('p', s, ouv, T0 + 31 * MIN, r)!;
  assert.equal(g.type, 'equipe_figee');
  assert.equal(g.cle, `equipe_figee:p:${T0}`);
  assert.match(g.ligne, /FIGÉE depuis 31 min .*T3, T4/);
  assert.equal(guetEquipe('p', s.map((x) => ({ ...x, dort: true })), ouv, T0 + 60 * MIN, r), null, 'toute l’équipe dort');
  assert.equal(guetEquipe('p', s, ouv, T0 + 60 * MIN, { ...r, equipe_figee_min: 0 }), null, '0 = jamais');
});

test('ST-4 : texte du sitrep', () => {
  const s = [session('p-chef', { occupe: true }), session('p-dev', { activite: T0 - 9 * MIN }), session('p-test', { vivante: false, etat: 'erreur' })];
  const t = [tache(1, { assigne: 'p-dev' }), tache(2, { assigne: 'p-dev', etat: 'bloquee' }), tache(3, { assigne: 'p-test', etat: 'faite', maj_le: T0 - MIN }), tache(4, { assigne: 'p-chef', etat: 'faite', maj_le: T0 - 90 * MIN })];
  const x = texteSitrep('p', s, t, T0, T0 - 60 * MIN, '10:00', 'Quota : Claude 5 h 40 %.');
  assert.match(x, /^\[sitrep\] p 10:00 — 3 session\(s\) : 1 au travail, 1 au repos, 1 arrêtée\(s\) \(p-test erreur\)\. Tâches : 2 ouverte\(s\) dont 1 bloquée\(s\), 1 faite\(s\) depuis le dernier point\. Quota/);
  assert.match(x, /- p-dev : au repos depuis 9 min · T1 T2⛔/);
});
