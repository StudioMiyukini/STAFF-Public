import { useState } from 'react';
import {
  PixelBar, PixelButton, PixelField, PixelPanel, PixelStage, type TeintePixel,
} from '@/registry/components/pixel-kit';
import {
  PaperColumns, PaperHalftone, PaperHeading, PaperNote, PaperRule, PaperSheet, PaperStamp,
} from '@/registry/components/paper-kit';
import { NeonButton, NeonPanel, NeonSign, NeonTube, NeonWall, type TeinteNeon } from '@/registry/components/neon-kit';
import { SwissCell, SwissGrid, SwissHeading, SwissNumber, SwissRule, SwissSheet, SwissTag } from '@/registry/components/swiss-kit';
import { Barre, Case, Curseur, Note, Pile, Segmente, Surface, d, type Demo } from './atelier';

/* -------------------------------------------------------------------------- */
/* pixel-kit                                                                   */
/* -------------------------------------------------------------------------- */

const TEINTES_PIXEL: readonly { valeur: TeintePixel }[] = [
  { valeur: 'ardoise' }, { valeur: 'sang' }, { valeur: 'foret' },
  { valeur: 'or' }, { valeur: 'ciel' }, { valeur: 'os' },
];

function DemoPixel() {
  const [teinte, setTeinte] = useState<TeintePixel>('ardoise');
  const [unite, setUnite] = useState(4);
  const [pv, setPv] = useState(62);
  const [nom, setNom] = useState('HUMAIN');

  return (
    <Pile>
      <Barre>
        <Segmente libelle="Teinte" valeur={teinte} onChange={setTeinte} options={TEINTES_PIXEL} />
        <Curseur libelle="Taille du pixel" valeur={unite} min={2} max={8} suffixe="px" onChange={setUnite} />
        <Curseur libelle="Points de vie" valeur={pv} min={0} max={100} onChange={setPv} />
      </Barre>

      <Surface sansPadding>
        <PixelStage className="p-6 sm:p-10">
          <div className="mx-auto grid max-w-xl gap-2">
            <PixelPanel titre={`▶ ${nom || 'sans nom'}`} teinte={teinte} unite={unite}>
              <div className="grid gap-3">
                <PixelBar valeur={pv} libelle="PV" blocs={10} teinte="sang" unite={unite} />
                <PixelBar valeur={4} max={8} libelle="MP" blocs={8} teinte="ciel" unite={unite} />
                <p className="text-[12px] leading-relaxed">
                  Le cadre n’a pas de bordure. Ce sont quatre ombres portées décalées d’un pixel : leur réunion forme
                  une croix, donc des angles creusés — exactement ce qu’une bordure ne sait pas faire.
                </p>
              </div>
            </PixelPanel>

            <PixelField
              id="px-nom"
              label="Nom du héros"
              unite={unite}
              value={nom}
              maxLength={8}
              onChange={(e) => setNom(e.target.value.toUpperCase())}
            />

            <div className="flex flex-wrap items-center">
              <PixelButton teinte="or" bord="#efece1" unite={unite} onClick={() => setPv((v) => Math.min(100, v + 20))}>
                Potion
              </PixelButton>
              <PixelButton teinte="sang" unite={unite} onClick={() => setPv((v) => Math.max(0, v - 15))}>
                Combattre
              </PixelButton>
              <PixelButton teinte="os" bord="#efece1" unite={unite} disabled>Fuir</PixelButton>
            </div>
          </div>
        </PixelStage>
      </Surface>

      <Note>
        Poussez la taille du pixel de 2 à 8 : le cadre, le liseré du haut et l’enfoncement au clic changent d’échelle
        ensemble. Une seule variable les porte tous les trois, ils ne peuvent donc pas se désaccorder — c’est ce qui
        permet de réutiliser le kit à n’importe quelle taille sans le redessiner.
      </Note>
      <Note>
        Le kit ne charge <em>aucune</em> police. Une police pixel est un fichier binaire sous licence, et ce registre
        ne sert que du code : en embarquer une engagerait celui qui installe sur des droits qu’il n’a pas demandés. La
        forme vient du cadre, pas des lettres.
      </Note>
      <Note>
        Le cadre contraste par défaut avec la <em>face</em> du composant. Sur ce ciel de nuit, les deux boutons clairs
        le forcent en os : leur cadre d’encre serait invisible. Un composant ne peut pas deviner ce qu’il y a derrière
        lui — mieux vaut un défaut raisonnable et une porte de sortie qu’une règle qui se trompe en silence.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* paper-kit                                                                   */
/* -------------------------------------------------------------------------- */

function DemoPaper() {
  const [maille, setMaille] = useState(6);
  const [rayon, setRayon] = useState(1.6);
  const [trame, setTrame] = useState(true);
  const [colonnes, setColonnes] = useState<'2' | '3'>('2');

  return (
    <Pile>
      <Barre>
        <Case libelle="Trame sur la feuille" actif={trame} onChange={setTrame} />
        <Curseur libelle="Maille" valeur={maille} min={3} max={16} suffixe="px" onChange={setMaille} />
        <Curseur libelle="Rayon du point" valeur={rayon} min={0.4} max={5} pas={0.2} suffixe="px" onChange={setRayon} />
        <Segmente
          libelle="Colonnes"
          valeur={colonnes}
          onChange={setColonnes}
          options={[{ valeur: '2' }, { valeur: '3' }] as const}
        />
      </Barre>

      <PaperSheet trame={trame}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <PaperHeading niveau={1} surtitre="Typographie · nº 12">
            L’imprimerie ne sait pas faire de gris
          </PaperHeading>
          <PaperStamp angle={-9}>épreuve</PaperStamp>
        </div>

        <PaperRule double className="my-5" />

        <PaperColumns colonnes={colonnes === '3' ? 3 : 2} lettrine>
          <p className="mb-3">
            Elle fait des points noirs plus ou moins gros, et l’œil fait le reste à distance. C’est exactement ce que
            reproduit un dégradé radial répété : un point par case, dont le rayon donne la densité. Poussez le rayon
            au-delà de trois pixels et la trame se referme en aplat — c’est le point où l’imprimeur passe au noir plein.
          </p>
          <p className="mb-3">
            L’effet est calculé, donc net à tous les zooms et recolorable d’une variable. Un scan de trame, lui,
            pixellise dès deux cents pour cent, et pèse le poids d’une image pour un résultat moins bon.
          </p>
          <p>
            Le tampon, à droite, n’est pas posé en opacité simple : il utilise le mode de fusion « produit ». L’encre
            s’ajoute à celle qui est déjà là, comme un vrai tampon sur un document déjà imprimé, au lieu d’éclaircir ce
            qu’il recouvre et de paraître flotter au-dessus.
          </p>
        </PaperColumns>

        <div className="mt-6 flex flex-col gap-4 sm:flex-row sm:items-center">
          <PaperHalftone maille={maille} rayon={rayon} className="h-20 flex-1" />
          <PaperNote className="sm:max-w-[18rem]">
            Maille de {maille} px, points de {rayon} px de rayon. La densité perçue est le rapport des deux, jamais le
            rayon seul.
          </PaperNote>
        </div>
      </PaperSheet>

      <Note>
        Montez le rayon à 3 px avec une maille de 6 : les points se touchent et la trame devient un aplat. Descendez la
        maille sous 4 px : elle disparaît à l’œil et ne sert plus qu’à salir légèrement le fond, ce qui est
        exactement son emploi sur une feuille entière.
      </Note>
      <Note>
        Les colonnes ne contiennent que du texte continu. Y mettre des boutons casserait l’ordre de tabulation, qui
        suit le flux du document et non ce que l’œil voit — un piège classique de la mise en page en colonnes.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* neon-kit                                                                    */
/* -------------------------------------------------------------------------- */

const TEINTES_NEON: readonly { valeur: TeinteNeon }[] = [
  { valeur: 'rose' }, { valeur: 'cyan' }, { valeur: 'ambre' },
  { valeur: 'menthe' }, { valeur: 'violet' }, { valeur: 'rouge' },
];

function DemoNeon() {
  const [teinte, setTeinte] = useState<TeinteNeon>('rose');
  const [eteint, setEteint] = useState(false);
  const [scintille, setScintille] = useState(false);

  return (
    <Pile>
      <Barre>
        <Segmente libelle="Teinte" valeur={teinte} onChange={setTeinte} options={TEINTES_NEON} />
        <Case libelle="Tube éteint" actif={eteint} onChange={setEteint} />
        <Case libelle="Scintillement" actif={scintille} onChange={setScintille} />
      </Barre>

      <Surface sansPadding>
        <NeonWall className="flex flex-col items-center gap-6 p-8 sm:p-12">
          <NeonSign teinte={teinte} taille="grand" eteint={eteint} scintille={scintille}>
            Chez l’opérateur
          </NeonSign>
          <NeonTube teinte={teinte} epaisseur={3} eteint={eteint} className="!w-56" />
          <NeonSign teinte="cyan" taille="petit" eteint={eteint}>ouvert jusqu’à 2 h</NeonSign>

          <div className="grid w-full max-w-2xl gap-4 sm:grid-cols-2">
            <NeonPanel titre="Le tube" teinte={teinte}>
              Quatre ombres empilées, de plus en plus larges et de moins en moins opaques. C’est la décroissance qui
              fait la lueur — une seule ombre très floutée donnerait un halo plat et laiteux.
            </NeonPanel>
            <NeonPanel titre="Le cœur" teinte="cyan">
              Le trait reste presque blanc et la couleur va au halo. Un néon vu de près est saturé sur les bords et
              brûlé au centre : colorer le texte à fond donnerait du texte coloré, pas une enseigne.
            </NeonPanel>
          </div>

          <div className="flex flex-wrap justify-center gap-3">
            <NeonButton teinte={teinte} eteint={eteint}>Réserver</NeonButton>
            <NeonButton teinte="menthe" eteint={eteint}>La carte</NeonButton>
            <NeonButton teinte="rouge" disabled>Complet</NeonButton>
          </div>
        </NeonWall>
      </Surface>

      <Note>
        Cochez « tube éteint » : le trait ne disparaît pas, il devient gris et mat. Le verre d’un néon coupé reste
        visible — c’est ce contraste allumé/éteint qui rend l’enseigne crédible, là où une simple baisse d’opacité
        donnerait un texte à moitié effacé.
      </Note>
      <Note>
        Le scintillement est <strong className="text-white/80">désactivé par défaut</strong>. Un clignotement rapide et
        très contrasté présente un risque de crise chez les personnes photosensibles ; la limite retenue par les
        critères d’accessibilité est de trois par seconde. Celui-ci tourne sur un cycle de sept secondes avec deux
        baisses courtes, et <code className="mx-1 font-mono text-white/60">prefers-reduced-motion</code> le coupe.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* swiss-kit                                                                   */
/* -------------------------------------------------------------------------- */

function DemoSwiss() {
  const [lignes, setLignes] = useState(true);
  const [colonnes, setColonnes] = useState(12);

  return (
    <Pile>
      <Barre>
        <Case libelle="Lignes de construction" actif={lignes} onChange={setLignes} />
        <Curseur libelle="Colonnes" valeur={colonnes} min={4} max={16} pas={2} onChange={setColonnes} />
      </Barre>

      <SwissSheet>
        <SwissGrid lignes={lignes} colonnes={colonnes}>
          <SwissCell etendue={Math.max(2, colonnes - 4)}>
            <SwissHeading niveau={1}>Ce qui fait la rigueur est ce qu’on retire</SwissHeading>
          </SwissCell>
          <SwissCell debut={Math.max(3, colonnes - 3)} etendue={4}>
            <div className="flex flex-wrap gap-2">
              <SwissTag accent>2026</SwissTag>
              <SwissTag>l’opérateur</SwissTag>
            </div>
          </SwissCell>

          <SwissCell etendue={colonnes}><SwissRule epais /></SwissCell>

          <SwissCell etendue={Math.max(2, Math.round(colonnes / 3))}>
            <SwissNumber valeur="42" legende="composants" accent />
          </SwissCell>
          <SwissCell etendue={Math.max(2, Math.round(colonnes / 3))}>
            <SwissNumber valeur="10" legende="thèmes" />
          </SwissCell>
          <SwissCell etendue={Math.max(2, colonnes - 2 * Math.round(colonnes / 3))}>
            <SwissNumber valeur="0" legende="clés d’API" />
          </SwissCell>

          <SwissCell etendue={colonnes}><SwissRule /></SwissCell>

          <SwissCell etendue={Math.max(2, Math.round(colonnes / 2))}>
            <p className="text-[14px] leading-[1.6]">
              Aucun arrondi, aucune ombre, aucun dégradé, une seule couleur d’accent. Les cellules ne sont pas placées
              à l’œil : chacune déclare de quelle colonne à quelle colonne elle va, et c’est ce qui fait qu’un bloc
              ajouté six mois plus tard reste aligné.
            </p>
          </SwissCell>
          <SwissCell debut={Math.max(2, Math.round(colonnes / 2) + 2)} etendue={Math.max(2, Math.round(colonnes / 2) - 1)}>
            <p className="text-[14px] leading-[1.6]">
              Les grands nombres sont en chiffres tabulaires. Sans cela, un compteur qui passe de 41 à 42 change de
              largeur et fait bouger toute la colonne — l’alignement qui justifiait la grille disparaîtrait au premier
              rafraîchissement.
            </p>
          </SwissCell>
        </SwissGrid>
      </SwissSheet>

      <Note>
        Affichez les lignes de construction et faites varier le nombre de colonnes : les blocs s’y raccrochent, ils ne
        sont jamais posés à une distance en pixels. Rétrécissez la fenêtre sous 640 px — la grille se replie en une
        colonne pleine, parce qu’une colonne de trente pixels de large ne contient rien.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

/*
 * @id     cmscore.demoStyles
 * @do     demontrer_styles
 * @role   ui
 * @layer  ui
 * @human  Démos « styles » : variations de thème et de style appliquées aux composants.
 */
export const DEMOS_STYLES: Record<string, Demo> = {
  'pixel-kit': d({
    propos: 'La taille du pixel au curseur, de 2 à 8 px : cadre, liseré et enfoncement suivent ensemble.',
    Rendu: DemoPixel,
    code: `<PixelStage>
  <PixelPanel titre="▶ HUMAIN" teinte="ardoise" unite={4}>
    <PixelBar valeur={62} libelle="PV" blocs={10} teinte="sang" unite={4} />
  </PixelPanel>

  <PixelField id="nom" label="Nom du héros" unite={4} maxLength={8} />
  <PixelButton teinte="or" unite={4} onClick={boire}>Potion</PixelButton>
</PixelStage>`,
  }),

  'paper-kit': d({
    propos: 'La trame réglable — montez le rayon jusqu’à ce qu’elle se referme en aplat.',
    Rendu: DemoPaper,
    code: `<PaperSheet trame>
  <PaperHeading niveau={1} surtitre="Typographie · nº 12">Un titre</PaperHeading>
  <PaperRule double />

  <PaperColumns colonnes={2} lettrine>
    <p>Du texte continu, et rien d'interactif : les colonnes cassent l'ordre de tabulation.</p>
  </PaperColumns>

  <PaperStamp angle={-9}>épreuve</PaperStamp>
  <PaperHalftone maille={6} rayon={1.6} className="h-20" />
</PaperSheet>`,
  }),

  'neon-kit': d({
    propos: 'Six teintes, l’état éteint qui garde le verre gris, et un scintillement qu’il faut demander.',
    Rendu: DemoNeon,
    code: `<NeonWall className="p-12">
  <NeonSign teinte="rose" taille="grand">Chez l’opérateur</NeonSign>
  <NeonTube teinte="rose" epaisseur={3} />

  <NeonPanel titre="Le tube" teinte="violet">Quatre ombres empilées.</NeonPanel>
  <NeonButton teinte="cyan">Réserver</NeonButton>

  {/* eteint : le verre reste, la lueur part */}
  <NeonSign teinte="rose" eteint>Fermé</NeonSign>
</NeonWall>`,
  }),

  'swiss-kit': d({
    propos: 'La grille rendue visible, et le nombre de colonnes réglable pour voir les blocs s’y raccrocher.',
    Rendu: DemoSwiss,
    code: `<SwissSheet>
  <SwissGrid colonnes={12} lignes>
    <SwissCell etendue={8}><SwissHeading niveau={1}>Un titre</SwissHeading></SwissCell>
    <SwissCell debut={9} etendue={4}><SwissTag accent>2026</SwissTag></SwissCell>

    <SwissCell etendue={12}><SwissRule epais /></SwissCell>
    <SwissCell etendue={4}><SwissNumber valeur="42" legende="composants" accent /></SwissCell>
  </SwissGrid>
</SwissSheet>`,
  }),
};
