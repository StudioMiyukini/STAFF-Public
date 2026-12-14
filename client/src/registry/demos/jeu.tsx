import { useState } from 'react';
import {
  ELEMENTS_RPG, RpgButton, RpgDivider, RpgElement, RpgEquipmentCard, RpgMenu, RpgPanel,
  RpgRarityCard, RpgSkillCard, RpgStage, RpgStars, RpgStat, type Element, type Rarete,
} from '@/registry/components/rpg-kit';
import { GachaBanner, GachaButton, GachaCard, GachaHistory, GachaPity } from '@/registry/components/gacha-kit';
import { Barre, BoutonDemo, Case, Curseur, Note, Pile, Segmente, Surface, d, type Demo } from './atelier';

/* -------------------------------------------------------------------------- */
/* rpg-kit                                                                     */
/* -------------------------------------------------------------------------- */

const PIECES: { nom: string; rarete: Rarete; type: string; element: Element }[] = [
  { nom: 'Lame de crépuscule', rarete: 5, type: 'Épée', element: 'foudre' },
  { nom: 'Éventail de brume', rarete: 4, type: 'Catalyseur', element: 'vent' },
  { nom: 'Arc de givre', rarete: 4, type: 'Arc', element: 'glace' },
  { nom: 'Marteau des grèves', rarete: 3, type: 'Arme d’hast', element: 'terre' },
];

function DemoRpg() {
  const [variante, setVariante] = useState<'parchemin' | 'nuit'>('nuit');
  const [choisie, setChoisie] = useState(0);
  const [niveau, setNiveau] = useState(70);
  const [ongletMenu, setOngletMenu] = useState('equipement');
  const piece = PIECES[choisie] ?? PIECES[0]!;
  const t = Math.min(10, 1 + Math.round(niveau / 11));

  return (
    <Pile>
      <Barre>
        <Segmente
          libelle="Panneau"
          valeur={variante}
          onChange={setVariante}
          options={[{ valeur: 'nuit' }, { valeur: 'parchemin' }] as const}
        />
        <Curseur libelle="Niveau" valeur={niveau} min={1} max={90} onChange={setNiveau} />
      </Barre>

      <Surface sansPadding>
        <RpgStage className="p-5 sm:p-8">
          <div className="grid gap-5 lg:grid-cols-[1.1fr_1fr]">
            <RpgPanel titre={piece.nom} variante={variante}>
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <RpgElement element={piece.element} />
                <RpgStars note={piece.rarete} />
                <span className="text-[12.5px] uppercase tracking-[0.14em] opacity-60">{piece.type}</span>
              </div>

              <RpgStat libelle="Attaque de base" valeur={(41 + niveau * 7).toLocaleString('fr-FR')} />
              <RpgStat libelle="Taux critique" valeur={`${(4.8 + niveau * 0.19).toFixed(1)} %`} bonus="+7,2 %" />
              <RpgStat libelle="Recharge d’énergie" valeur={`${(100 + niveau * 0.7).toFixed(0)} %`} />
              <RpgStat libelle="Maîtrise" valeur={(niveau * 2.4).toFixed(0)} bonus="+40" />

              <RpgDivider className="my-4" />

              <p className="text-[12.5px] leading-relaxed opacity-75">
                Les quatre cartouches d’angle sont un seul motif — un L et un losange — pivoté de 90° quatre fois. Le
                coin haut-gauche devient le coin haut-droit sans qu’on redessine quoi que ce soit.
              </p>

              <div className="mt-4 flex flex-wrap gap-2.5">
                <RpgButton taille="petit">Équiper</RpgButton>
                <RpgButton ton="nuit" taille="petit">Améliorer</RpgButton>
                <RpgButton ton="nuit" taille="petit" disabled>Recycler</RpgButton>
              </div>
            </RpgPanel>

            <div className="grid content-start gap-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
                {PIECES.map((p, i) => (
                  <RpgRarityCard
                    key={p.nom}
                    nom={p.nom}
                    rarete={p.rarete}
                    type={p.type}
                    element={p.element}
                    onClick={() => setChoisie(i)}
                    className={i === choisie ? 'ring-2 ring-[#f0d493]' : undefined}
                  >
                    <span className="text-[26px] opacity-60" aria-hidden>❖</span>
                  </RpgRarityCard>
                ))}
              </div>

              <RpgPanel titre="Éléments" variante={variante}>
                <ul className="flex flex-wrap gap-4">
                  {ELEMENTS_RPG.map((e) => (
                    <li key={e.nom} className="flex flex-col items-center gap-1.5">
                      <RpgElement element={e.nom} taille={30} />
                      <span className="text-[11px] capitalize opacity-70">{e.nom}</span>
                    </li>
                  ))}
                </ul>
              </RpgPanel>
            </div>
          </div>
        </RpgStage>
      </Surface>

      {/* Écran façon pause : menu à gauche, équipement et compétences à droite. */}
      <Surface sansPadding>
        <RpgStage className="p-5 sm:p-8">
          <div className="grid gap-5 lg:grid-cols-[230px_1fr]">
            <RpgMenu
              titre="Voyageuse · Nv. 60"
              valeur={ongletMenu}
              onChange={setOngletMenu}
              items={[
                { id: 'personnages', libelle: 'Personnages', glyphe: '⬡' },
                { id: 'equipement', libelle: 'Équipement', glyphe: '▣', badge: 4 },
                { id: 'competences', libelle: 'Compétences', glyphe: '✦' },
                { id: 'carte', libelle: 'Carte', glyphe: '❖' },
                { id: 'voeux', libelle: 'Vœux', glyphe: '★' },
                { id: 'reglages', libelle: 'Réglages', glyphe: '◆' },
              ]}
            />

            <div className="grid content-start gap-6">
              <div>
                <h4 className="mb-2.5 text-[12px] uppercase tracking-[0.14em]" style={{ color: '#d3bc8e' }}>Équipement</h4>
                <div className="flex flex-wrap gap-4">
                  <RpgEquipmentCard
                    nom="Serment du crépuscule"
                    emplacement="Fleur de vie"
                    rarete={5}
                    niveau={Math.min(20, Math.round(niveau / 4.5))}
                    element={piece.element}
                    statPrincipale={{ libelle: 'PV', valeur: (2000 + niveau * 40).toLocaleString('fr-FR') }}
                    sousStats={[
                      { libelle: 'Taux critique', valeur: `${(3.1 + niveau * 0.12).toFixed(1)} %` },
                      { libelle: 'Dégâts critiques', valeur: `${(7 + niveau * 0.2).toFixed(1)} %` },
                      { libelle: 'Maîtrise élémentaire', valeur: Math.round(niveau * 1.6) },
                      { libelle: 'ATQ', valeur: `+${Math.round(9 + niveau * 0.5)}` },
                    ]}
                  />
                  <RpgEquipmentCard
                    nom="Écho des grèves"
                    emplacement="Sablier"
                    rarete={4}
                    niveau={Math.min(16, Math.round(niveau / 5.5))}
                    statPrincipale={{ libelle: 'Recharge d’énergie', valeur: `${(51 + niveau * 0.6).toFixed(1)} %` }}
                    sousStats={[
                      { libelle: 'PV', valeur: `+${Math.round(200 + niveau * 8)}` },
                      { libelle: 'DÉF', valeur: `+${Math.round(12 + niveau * 0.6)}` },
                      { libelle: 'ATQ', valeur: `${(4 + niveau * 0.1).toFixed(1)} %` },
                    ]}
                  />
                </div>
              </div>

              <div>
                <h4 className="mb-2.5 text-[12px] uppercase tracking-[0.14em]" style={{ color: '#d3bc8e' }}>Compétences</h4>
                <div className="grid gap-3">
                  <RpgSkillCard nom="Frappe cadencée" type="normale" element={piece.element} niveau={t}
                    description="Jusqu’à cinq attaques enchaînées ; la dernière projette la cible." />
                  <RpgSkillCard nom="Souffle d’orage" type="competence" element={piece.element} niveau={t} recharge="6 s"
                    description="Libère une onde élémentaire qui marque les ennemis touchés." />
                  <RpgSkillCard nom="Jugement céleste" type="dechainement" element={piece.element} niveau={t} recharge="15 s" cout="80 énergie"
                    description="Fait s’abattre une pluie d’éclats sur une large zone pendant huit secondes." />
                </div>
              </div>
            </div>
          </div>
        </RpgStage>
      </Surface>

      <Note>
        Regardez les sept pastilles en niveaux de gris — ou simplement en plissant les yeux : elles restent
        distinctes. C’est le défaut du genre traité plutôt que repris. Ces interfaces codent l’élément par la
        <em> couleur seule</em>, et un feu orangé contre une terre dorée, ou un vent turquoise contre une glace cyan,
        deviennent le même disque pour une partie des joueurs. Chaque élément porte donc ici une forme propre, et son
        nom dans un attribut accessible.
      </Note>
      <Note>
        Les étoiles sont masquées une par une et la note passe par un libellé unique — « 5 étoiles sur 5 ». Cinq
        formes annoncées à la suite n’apprendraient rien à qui écoute.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* gacha-kit                                                                   */
/* -------------------------------------------------------------------------- */

const BUTIN: { nom: string; rarete: 3 | 4 | 5; type: string }[] = [
  { nom: 'Éclat de lune', rarete: 3, type: 'Matériau' },
  { nom: 'Plume de suie', rarete: 3, type: 'Matériau' },
  { nom: 'Grimoire des marées', rarete: 4, type: 'Catalyseur' },
  { nom: 'Écaille d’aurore', rarete: 3, type: 'Matériau' },
  { nom: 'Lame de crépuscule', rarete: 5, type: 'Épée' },
  { nom: 'Fil d’argent', rarete: 3, type: 'Matériau' },
  { nom: 'Cor de brume', rarete: 4, type: 'Arc' },
  { nom: 'Sel de comète', rarete: 3, type: 'Matériau' },
  { nom: 'Braise dormante', rarete: 3, type: 'Matériau' },
  { nom: 'Anneau de veille', rarete: 4, type: 'Artéfact' },
];

function DemoGacha() {
  const [ouvertes, setOuvertes] = useState(false);
  const [enSalve, setEnSalve] = useState(true);
  const [pity, setPity] = useState(68);
  const [historique, setHistorique] = useState<{ cle: string; nom: string; rarete: 3 | 4 | 5; quand: string }[]>([]);

  const tirer = () => {
    setOuvertes(false);
    // Un tour de boucle avant de rouvrir, sinon React regroupe les deux etats
    // et les cartes ne se retournent jamais.
    setTimeout(() => setOuvertes(true), 60);
    setPity((p) => (p + 10 >= 90 ? 0 : p + 10));
    setHistorique((h) =>
      [
        ...BUTIN.filter((b) => b.rarete >= 4).map((b, i) => ({
          cle: `${h.length}-${i}`,
          nom: b.nom,
          rarete: b.rarete,
          quand: `${String(10 + h.length).padStart(2, '0')}:24`,
        })),
        ...h,
      ].slice(0, 8),
    );
  };

  return (
    <Pile>
      <Barre>
        <Case libelle="Révélation en cascade" actif={enSalve} onChange={setEnSalve} />
        <Curseur libelle="Compteur" valeur={pity} min={0} max={90} onChange={setPity} />
        <BoutonDemo onClick={() => { setOuvertes(false); setHistorique([]); }}>Réinitialiser</BoutonDemo>
      </Barre>

      <GachaBanner
        titre="Éclat d’étoile"
        sousTitre="ÉVÉNEMENT LIMITÉ · SE TERMINE DANS 6 JOURS"
        action={
          <>
            <GachaButton cout="160" onClick={tirer}>Tirer ×1</GachaButton>
            <GachaButton cout="1 600" onClick={tirer}>Tirer ×10</GachaButton>
          </>
        }
      >
        <div className="mx-auto max-w-md">
          <GachaPity valeur={pity} seuil={90} />
        </div>

        <div className="mt-7 grid grid-cols-5 gap-2 sm:gap-3">
          {BUTIN.map((b, i) => (
            <GachaCard
              key={`${b.nom}-${i}`}
              ouverte={ouvertes}
              delai={enSalve ? i * 140 : 0}
              rarete={b.rarete}
              nom={b.nom}
              type={b.type}
              onOuvrir={() => setOuvertes(true)}
            />
          ))}
        </div>
      </GachaBanner>

      {historique.length > 0 && (
        <Surface>
          <h4 className="mb-2 text-[12px] uppercase tracking-[0.16em] text-white/40">Historique — 4★ et plus</h4>
          <GachaHistory entrees={historique} />
        </Surface>
      )}

      <Note>
        Poussez le compteur à 90 : la jauge passe à l’or <em>et</em> le texte devient « garantie atteinte ». C’est le
        seul élément de cet écran dont dépend une décision, il est donc traité comme une vraie barre de progression —
        valeur, minimum et maximum exposés, et l’état annoncé plutôt que seulement coloré. Un compteur dont la valeur
        ne vit que dans le pixel n’informe que ceux qui voient.
      </Note>
      <Note>
        Les vingt-quatre rayons derrière la bannière sont un seul
        <code className="mx-1 font-mono text-white/60">repeating-conic-gradient</code> — pas un SVG, pas une image. Les
        cartes se retournent par <code className="mx-1 font-mono text-white/60">rotateY</code> sur le parent avec
        <code className="mx-1 font-mono text-white/60">backface-visibility: hidden</code> sur chaque face : rien à
        synchroniser, l’avant disparaît exactement quand l’arrière apparaît.
      </Note>
      <Note>
        Décochez la cascade : les dix cartes se retournent ensemble. Le décalage est un simple délai passé par
        l’appelant — le composant ne décide pas seul du moment où le résultat apparaît, sans quoi enchaîner dix
        révélations serait impossible.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

/*
 * @id     cmscore.demoJeu
 * @do     demontrer_kits_jeu
 * @role   ui
 * @layer  ui
 * @human  Démos « jeu » : kits d'interface de jeu (HUD, RPG, XP, gacha) en situation.
 */
export const DEMOS_JEU: Record<string, Demo> = {
  'rpg-kit': d({
    propos: 'Un écran de personnage complet — quatre cartes de rareté sélectionnables, sept éléments, statistiques qui suivent le niveau.',
    Rendu: DemoRpg,
    code: `<RpgStage className="p-8">
  <RpgPanel titre="Lame de crépuscule" variante="nuit">
    <RpgElement element="foudre" />
    <RpgStars note={5} />

    <RpgStat libelle="Attaque de base" valeur="531" />
    <RpgStat libelle="Taux critique" valeur="18,1 %" bonus="+7,2 %" />
    <RpgDivider />
    <RpgButton>Équiper</RpgButton>
  </RpgPanel>

  <RpgRarityCard nom="Arc de givre" rarete={4} type="Arc" element="glace" onClick={choisir} />
</RpgStage>`,
  }),

  'gacha-kit': d({
    propos: 'Dix cartes qui se retournent en cascade, un compteur de garantie pilotable et l’historique qui se remplit.',
    Rendu: DemoGacha,
    code: `<GachaBanner
  titre="Éclat d'étoile"
  sousTitre="ÉVÉNEMENT LIMITÉ"
  action={<GachaButton cout="1 600" onClick={tirer}>Tirer ×10</GachaButton>}
>
  <GachaPity valeur={68} seuil={90} />

  {butin.map((b, i) => (
    <GachaCard key={b.nom} ouverte={ouvertes} delai={i * 140}
      rarete={b.rarete} nom={b.nom} type={b.type} />
  ))}
</GachaBanner>`,
  }),
};
