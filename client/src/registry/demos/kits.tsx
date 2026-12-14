import { useState } from 'react';
import {
  CuteBar,
  CuteButton,
  CuteDialog,
  CuteIconButton,
  CutePanel,
  CuteSlot,
  type TeinteCute,
} from '@/registry/components/cute-kit';
import { XpButton, XpDesktop, XpField, XpTaskPanel, XpTaskbar, XpWindow } from '@/registry/components/xp-kit';
import {
  BrutalBadge, BrutalButton, BrutalCard, BrutalField, BrutalStage, BrutalTicker,
  type TeinteBrutale,
} from '@/registry/components/brutal-kit';
import { GlassButton, GlassField, GlassNav, GlassPanel, GlassScene } from '@/registry/components/glass-kit';
import { CrtBar, CrtButton, CrtLine, CrtPrompt, CrtScreen, type TeinteCrt } from '@/registry/components/crt-kit';
import {
  ClayBubble, ClayButton, ClayCard, ClayField, ClayStage, ClayToggle,
  type TeinteClay,
} from '@/registry/components/clay-kit';
import { Barre, BoutonDemo, Case, Curseur, Note, Pile, Segmente, Surface, d, type Demo } from './atelier';

/* -------------------------------------------------------------------------- */
/* cute-kit                                                                    */
/* -------------------------------------------------------------------------- */

const TEINTES: readonly { valeur: TeinteCute }[] = [
  { valeur: 'bleu' }, { valeur: 'rouge' }, { valeur: 'jaune' },
  { valeur: 'menthe' }, { valeur: 'creme' }, { valeur: 'prune' },
];

const OBJETS = [
  { cle: 'cle', icone: '🗝', quantite: 3, libelle: 'Clé rouillée' },
  { cle: 'gemme', icone: '💎', quantite: 1, libelle: 'Gemme' },
  { cle: 'potion', icone: '🧪', quantite: 7, libelle: 'Potion' },
];

function DemoCute() {
  const [teinte, setTeinte] = useState<TeinteCute>('bleu');
  const [vie, setVie] = useState(72);
  const [modale, setModale] = useState(false);
  const [choisi, setChoisi] = useState<string | null>(null);

  return (
    <Pile>
      <Barre>
        <Segmente libelle="Teinte" valeur={teinte} onChange={setTeinte} options={TEINTES} />
        <Curseur libelle="Points de vie" valeur={vie} min={0} max={100} onChange={setVie} />
      </Barre>

      <div className="rounded-2xl p-5 sm:p-8" style={{ background: '#f4a6bd' }}>
        <div className="mx-auto grid max-w-2xl gap-5">
          <CutePanel titre="Aventurier" teinte="creme">
            <div className="grid gap-4">
              <CuteBar valeur={vie} teinte="rouge" libelle="Points de vie" segments={5} />
              <CuteBar valeur={40} teinte="bleu" libelle="Mana" segments={4} />

              <div>
                <p className="mb-2 text-[12px] font-bold uppercase tracking-wide" style={{ color: '#7a5b45' }}>Sac</p>
                <div className="flex flex-wrap gap-2">
                  {OBJETS.map((o) => (
                    <CuteSlot
                      key={o.cle}
                      quantite={o.quantite}
                      libelle={o.libelle}
                      onClick={() => setChoisi(o.libelle)}
                    >
                      <span className="text-xl">{o.icone}</span>
                    </CuteSlot>
                  ))}
                  <CuteSlot vide />
                  <CuteSlot vide />
                </div>
                {choisi && (
                  <p className="mt-2 text-[12.5px]" style={{ color: '#7a5b45' }}>
                    Sélection : <strong>{choisi}</strong>
                  </p>
                )}
              </div>
            </div>
          </CutePanel>

          <div className="flex flex-wrap items-center gap-2.5">
            <CuteButton teinte={teinte} taille="grand" onClick={() => setModale(true)}>Jouer</CuteButton>
            <CuteButton teinte="jaune">Boutique</CuteButton>
            <CuteButton teinte="creme" taille="petit">Options</CuteButton>
            <CuteIconButton teinte="menthe" libelle="Réglages"><span>⚙</span></CuteIconButton>
            <CuteIconButton teinte="rouge" libelle="Quitter"><span>✕</span></CuteIconButton>
          </div>

          <CuteButton teinte={teinte} pleineLargeur>Continuer la partie</CuteButton>
        </div>
      </div>

      <CuteDialog
        ouvert={modale}
        onClose={() => setModale(false)}
        titre="Prêt ?"
        teinte={teinte}
        pied={
          <>
            <CuteButton teinte="creme" taille="petit" onClick={() => setModale(false)}>Plus tard</CuteButton>
            <CuteButton teinte={teinte} taille="petit" onClick={() => setModale(false)}>C’est parti</CuteButton>
          </>
        }
      >
        La partie reprendra au dernier point de sauvegarde.
      </CuteDialog>

      <Note>
        Maintenez un bouton enfoncé : il descend exactement de la hauteur de sa « lèvre », celle-ci disparaît, et rien
        ne bouge autour. Le relief tient à un aplat <em>décalé</em> et non flouté — le flou donne du réalisme, l’aplat
        donne du jouet. Descendez les points de vie sous 25 : la jauge change de teinte toute seule.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* xp-kit                                                                      */
/* -------------------------------------------------------------------------- */

function DemoXp() {
  const [ouverte, setOuverte] = useState(true);
  const [reduite, setReduite] = useState(false);
  const [actif, setActif] = useState(true);
  const [recherche, setRecherche] = useState('');

  return (
    <Pile>
      <Barre>
        <Case libelle="Fenêtre au premier plan" actif={actif} onChange={setActif} />
        {!ouverte && <BoutonDemo onClick={() => { setOuverte(true); setReduite(false); }}>Rouvrir la fenêtre</BoutonDemo>}
      </Barre>

      <Surface sansPadding>
        <XpDesktop className="flex h-[26rem] flex-col">
          <div className="min-h-0 flex-1 overflow-hidden p-6">
            {ouverte && !reduite && (
              <XpWindow
                titre="Poste de travail"
                icone={<span aria-hidden>▣</span>}
                actif={actif}
                onReduire={() => setReduite(true)}
                onAgrandir={() => {}}
                onFermer={() => setOuverte(false)}
                className="mx-auto max-w-xl"
              >
                <div className="flex flex-col gap-2 p-2" style={{ background: '#ece9d8' }}>
                  <div className="flex gap-2">
                    <XpTaskPanel titre="Gestion du système" className="w-44 shrink-0">
                      <span>Informations</span>
                      <span>Ajouter un programme</span>
                      <span>Modifier un paramètre</span>
                    </XpTaskPanel>

                    <div className="flex min-w-0 flex-1 flex-col gap-2">
                      <p className="text-[11px] font-bold text-[#0c327d]" style={{ fontFamily: 'Tahoma, sans-serif' }}>
                        Disques durs
                      </p>
                      <XpField label="Rechercher" value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="nom du fichier" />
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        <XpButton>Ouvrir</XpButton>
                        <XpButton>Propriétés</XpButton>
                        <XpButton disabled>Formater</XpButton>
                      </div>
                      {recherche && (
                        <p className="text-[11px] text-[#333]" style={{ fontFamily: 'Tahoma, sans-serif' }}>
                          Aucun résultat pour « {recherche} ».
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </XpWindow>
            )}
          </div>

          <XpTaskbar
            heure="10:23"
            onDemarrer={() => { setOuverte(true); setReduite(false); }}
            taches={ouverte ? [{ cle: 'poste', libelle: 'Poste de travail', actif: !reduite }] : []}
          />
        </XpDesktop>
      </Surface>

      <Note>
        Les trois boutons de titre fonctionnent : réduisez, puis cliquez sur la tâche dans la barre du bas — non,
        cliquez sur « démarrer », la démo la restaure. Décochez « premier plan » : la barre de titre pâlit, comme
        l’originale. Le champ de recherche est <em>creusé</em> pendant que les boutons ressortent : cette seule
        opposition dit ce qui est cliquable, sans une ligne de texte d’aide.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* brutal-kit                                                                  */
/* -------------------------------------------------------------------------- */

const TEINTES_BRUTALES: readonly { valeur: TeinteBrutale }[] = [
  { valeur: 'jaune' }, { valeur: 'rose' }, { valeur: 'cyan' },
  { valeur: 'menthe' }, { valeur: 'lavande' }, { valeur: 'blanc' },
];

function DemoBrutal() {
  const [teinte, setTeinte] = useState<TeinteBrutale>('jaune');
  const [panier, setPanier] = useState(0);

  return (
    <Pile>
      <Barre>
        <Segmente libelle="Teinte" valeur={teinte} onChange={setTeinte} options={TEINTES_BRUTALES} />
      </Barre>

      <Surface sansPadding>
        <BrutalTicker teinte="cyan" vitesse={16}>
          <span>livraison offerte dès 40 €</span>
          <span aria-hidden>★</span>
          <span>retours sous 30 jours</span>
          <span aria-hidden>★</span>
          <span>stock limité</span>
          <span aria-hidden>★</span>
        </BrutalTicker>

        <BrutalStage className="grid gap-5 sm:grid-cols-[1.2fr_1fr] sm:p-8">
          <BrutalCard titre="Abonnement studio" teinte="blanc">
            <div className="mb-3 flex flex-wrap gap-2">
              <BrutalBadge teinte="menthe">nouveau</BrutalBadge>
              <BrutalBadge teinte="rose">-20 %</BrutalBadge>
            </div>
            <p>
              Le trait fait 3 px et l’ombre n’a aucun flou : ce n’est pas une ombre, c’est un duplicata décalé de la
              forme. L’objet paraît découpé et posé, jamais éclairé.
            </p>
            <p className="mt-3 text-[26px] font-extrabold">19 € <span className="text-[14px] font-bold">/ mois</span></p>
          </BrutalCard>

          <div className="grid content-start gap-4">
            <BrutalField id="brut-courriel" label="Votre courriel" placeholder="vous@exemple.fr" aide="Sans engagement." />
            <BrutalButton teinte={teinte} taille="grand" pleineLargeur onClick={() => setPanier((n) => n + 1)}>
              Ajouter au panier
            </BrutalButton>
            <div className="flex flex-wrap items-center gap-3">
              <BrutalButton teinte="blanc" taille="petit">Comparer</BrutalButton>
              <BrutalButton teinte="blanc" taille="petit" disabled>Épuisé</BrutalButton>
              <span className="text-[13px] font-extrabold uppercase" style={{ color: '#12100e' }}>
                Panier : {panier}
              </span>
            </div>
          </div>
        </BrutalStage>
      </Surface>

      <Note>
        Maintenez un bouton enfoncé. Il descend de la distance exacte de son ombre, et l’ombre disparaît au même
        instant : les deux se compensent, la boîte occupe toujours le même rectangle et rien ne bouge autour. Une seule
        variable CSS porte cette distance, l’ombre et l’enfoncement ne peuvent donc pas se désaccorder.
      </Note>
      <Note>
        Tabulez : l’anneau de focus est bleu vif, une teinte qui n’existe nulle part ailleurs dans le kit. Un contour
        fin se noierait dans un trait de 3 px, et au clavier on ne pourrait pas le distinguer du survol.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* glass-kit                                                                   */
/* -------------------------------------------------------------------------- */

function DemoGlass() {
  const [voile, setVoile] = useState(true);
  const [fort, setFort] = useState(false);

  return (
    <Pile>
      <Barre>
        <Case libelle="Voile sous le texte" actif={voile} onChange={setVoile} />
        <Case libelle="Surface plus dense" actif={fort} onChange={setFort} />
      </Barre>

      <Surface sansPadding>
        <GlassScene className="p-5 sm:p-8">
          <GlassNav
            marque="Halo"
            liens={[
              { libelle: 'Accueil', href: '#', actif: true },
              { libelle: 'Galerie', href: '#' },
              { libelle: 'Tarifs', href: '#' },
            ]}
            action={<GlassButton primaire className="!px-4 !py-1.5 !text-[12.5px]">Essayer</GlassButton>}
          />

          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <GlassPanel titre="Ce que fait le flou" voile={voile} fort={fort}>
              <p>
                Le flou seul donne un calque laiteux. C’est la <strong className="text-white">saturation</strong> qui
                laisse passer les couleurs du décor et donne l’impression de matière. Le liseré clair sur l’arête haute
                fait le reste — c’est le détail que les imitations oublient.
              </p>
              <div className="mt-3 flex gap-2">
                <GlassButton primaire>Continuer</GlassButton>
                <GlassButton>Annuler</GlassButton>
              </div>
            </GlassPanel>

            <GlassPanel titre="Connexion" voile={voile} fort={fort}>
              <div className="grid gap-3">
                <GlassField id="verre-id" label="Identifiant" placeholder="vous@exemple.fr" />
                <GlassField id="verre-mdp" label="Mot de passe" type="password" placeholder="••••••••" />
                <GlassButton primaire className="mt-1">Entrer</GlassButton>
              </div>
            </GlassPanel>
          </div>
        </GlassScene>
      </Surface>

      <Note>
        Décochez le voile et lisez le paragraphe pendant que les halos passent dessous : le contraste devient une
        propriété du <em>décor</em>, pas du composant. Sur une photo de client, c’est exactement le problème. Le voile
        pose un dégradé sombre sous le contenu et rend le texte prévisible.
      </Note>
      <Note>
        Là où <code className="mx-1 font-mono text-white/60">backdrop-filter</code> manque, une règle
        <code className="mx-1 font-mono text-white/60">@supports not</code> rend les surfaces franchement opaques.
        Sans elle, le navigateur afficherait un cadre transparent — donc du texte posé sur le décor.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* crt-kit                                                                     */
/* -------------------------------------------------------------------------- */

function DemoCrt() {
  const [teinte, setTeinte] = useState<TeinteCrt>('vert');
  const [lignes, setLignes] = useState(true);
  const [charge, setCharge] = useState(62);
  const [journal, setJournal] = useState<string[]>([]);

  return (
    <Pile>
      <Barre>
        <Segmente
          libelle="Phosphore"
          valeur={teinte}
          onChange={setTeinte}
          options={[{ valeur: 'vert' }, { valeur: 'ambre' }, { valeur: 'glace' }] as const}
        />
        <Case libelle="Lignes de balayage" actif={lignes} onChange={setLignes} />
        <Curseur libelle="Charge" valeur={charge} min={0} max={100} onChange={setCharge} />
      </Barre>

      <CrtScreen teinte={teinte} titre="admin@atlas — tty1" lignes={lignes}>
        <CrtLine>systemctl status staff-ui</CrtLine>
        <CrtLine sortie="● staff-ui.service — registre de composants" />
        <CrtLine sortie="   Actif : running depuis 14 j 6 h" />
        <CrtLine>df -h /srv</CrtLine>
        <CrtLine sortie="   /dev/sda2   412G   258G   154G   63%" />
        {journal.map((l, i) => (
          <CrtLine key={i} sortie={l} />
        ))}
        <CrtPrompt texte="" />

        <div className="mt-4 flex flex-col gap-3">
          <CrtBar valeur={charge} libelle="cpu" />
          <div className="flex flex-wrap gap-2">
            <CrtButton onClick={() => setJournal((j) => [...j, '   → redémarrage demandé'])}>redémarrer</CrtButton>
            <CrtButton onClick={() => setJournal([])}>vider</CrtButton>
            <CrtButton disabled>arrêter</CrtButton>
          </div>
        </div>
      </CrtScreen>

      <Note>
        Coupez les lignes de balayage et relisez : c’est plus confortable. Elles sont à 28 % de noir sur 1 px pour 3 —
        au-delà, elles cessent d’évoquer un écran et deviennent une grille qui gêne la lecture.
      </Note>
      <Note>
        Le curseur bat à 1 Hz. Les critères d’accessibilité visent les clignotements au-delà de 3 Hz, qui présentent un
        risque de crise ; on reste loin en dessous, et le curseur se fige quand même sous mouvement réduit. Sélectionnez
        le texte du terminal : c’est du vrai texte, copiable et lisible par une synthèse vocale — tout le décor, lui,
        est masqué.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* clay-kit                                                                    */
/* -------------------------------------------------------------------------- */

const TEINTES_CLAY: readonly { valeur: TeinteClay }[] = [
  { valeur: 'peche' }, { valeur: 'lilas' }, { valeur: 'ciel' },
  { valeur: 'mousse' }, { valeur: 'sable' }, { valeur: 'ivoire' },
];

function DemoClay() {
  const [teinte, setTeinte] = useState<TeinteClay>('peche');
  const [reglages, setReglages] = useState({ sons: true, veille: false, sync: true });

  return (
    <Pile>
      <Barre>
        <Segmente libelle="Teinte" valeur={teinte} onChange={setTeinte} options={TEINTES_CLAY} />
      </Barre>

      <Surface sansPadding>
        <ClayStage className="grid gap-5 sm:grid-cols-2 sm:p-8">
          <ClayCard titre="Van Jean">
            <div className="mb-4 flex items-center gap-3">
              <ClayBubble teinte={teinte} taille={52}>VJ</ClayBubble>
              <div>
                <p className="text-[13px] font-bold">Administration système</p>
                <p className="text-[12px] opacity-70">24 services · 3 régions</p>
              </div>
            </div>
            <p>
              Trois ombres sur la même boîte : une interne claire en bas à droite, une interne sombre en haut à gauche,
              et une externe très diffuse. Ce sont les deux internes, inverses l’une de l’autre, qui font l’épaisseur.
            </p>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <ClayButton teinte={teinte} taille="petit">Suivre</ClayButton>
              <ClayButton teinte="ivoire" taille="petit">Message</ClayButton>
            </div>
          </ClayCard>

          <ClayCard titre="Réglages" teinte="ivoire">
            <div className="grid gap-3.5">
              <ClayToggle actif={reglages.sons} onChange={(v) => setReglages((r) => ({ ...r, sons: v }))} label="Sons" teinte={teinte} />
              <ClayToggle actif={reglages.veille} onChange={(v) => setReglages((r) => ({ ...r, veille: v }))} label="Mise en veille" teinte={teinte} />
              <ClayToggle actif={reglages.sync} onChange={(v) => setReglages((r) => ({ ...r, sync: v }))} label="Synchronisation" teinte={teinte} />
              <ClayField id="clay-nom" label="Nom de l’appareil" defaultValue="atlas" />
              <ClayButton teinte={teinte} pleineLargeur>Enregistrer</ClayButton>
            </div>
          </ClayCard>
        </ClayStage>
      </Surface>

      <Note>
        Le néomorphisme dont ce style descend a un défaut connu : ses contrôles ne se distinguent du fond que par leurs
        ombres, ce qui donne des boutons qu’on ne voit pas. Ici les éléments interactifs portent une teinte franche —
        ils restent identifiables même si l’on retire toutes les ombres. Le champ, lui, est <em>creusé</em> : cette
        opposition dit ce qui se clique et ce qui se remplit.
      </Note>
      <Note>
        L’encre est un brun profond et non un gris pâle. Sur les six teintes du kit, le texte tient au-dessus de 7:1,
        soit le niveau AAA — un thème « doux » n’oblige pas à un contraste mou.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

/*
 * @id     cmscore.demoKits
 * @do     demontrer_kits_style
 * @role   ui
 * @layer  ui
 * @human  Démos « kits » : panorama des kits stylistiques (glass, clay, neon, pixel…).
 */
export const DEMOS_KITS: Record<string, Demo> = {
  'brutal-kit': d({
    propos: 'Une page marchande complète : ticker, carte, champ, boutons — et l’enfoncement au clic qui ne décale rien.',
    Rendu: DemoBrutal,
    code: `<BrutalStage>
  <BrutalCard titre="Abonnement studio">
    <BrutalBadge teinte="menthe">nouveau</BrutalBadge>
  </BrutalCard>
  <BrutalField id="courriel" label="Votre courriel" aide="Sans engagement." />
  <BrutalButton teinte="jaune" taille="grand" pleineLargeur onClick={ajouter}>
    Ajouter au panier
  </BrutalButton>
</BrutalStage>

<BrutalTicker teinte="cyan" vitesse={16}>
  <span>livraison offerte</span>
</BrutalTicker>`,
  }),

  'glass-kit': d({
    propos: 'Le verre posé sur un décor qui bouge — avec le voile de lisibilité qu’on peut retirer pour voir le problème.',
    Rendu: DemoGlass,
    code: `<GlassScene className="p-8">
  <GlassNav marque="Halo" liens={[{ libelle: 'Accueil', href: '#', actif: true }]}
    action={<GlassButton primaire>Essayer</GlassButton>} />

  {/* voile : indispensable dès qu'il y a du texte long */}
  <GlassPanel titre="Connexion" voile>
    <GlassField id="id" label="Identifiant" />
    <GlassButton primaire>Entrer</GlassButton>
  </GlassPanel>
</GlassScene>`,
  }),

  'crt-kit': d({
    propos: 'Trois phosphores, les lignes de balayage débrayables, une jauge en blocs et des boutons qui écrivent dans le terminal.',
    Rendu: DemoCrt,
    code: `<CrtScreen teinte="vert" titre="admin@atlas — tty1">
  <CrtLine>systemctl status staff-ui</CrtLine>
  <CrtLine sortie="● Actif : running depuis 14 j" />
  <CrtPrompt />

  <CrtBar valeur={62} libelle="cpu" />
  <CrtButton onClick={redemarrer}>redémarrer</CrtButton>
</CrtScreen>`,
  }),

  'clay-kit': d({
    propos: 'Deux cartes, six teintes, des interrupteurs qui basculent et un champ creusé.',
    Rendu: DemoClay,
    code: `<ClayStage>
  <ClayCard titre="Van Jean">
    <ClayBubble teinte="peche" taille={52}>VJ</ClayBubble>
    <ClayButton teinte="peche" taille="petit">Suivre</ClayButton>
  </ClayCard>

  <ClayCard titre="Réglages" teinte="ivoire">
    <ClayToggle actif={sons} onChange={setSons} label="Sons" />
    <ClayField id="nom" label="Nom de l'appareil" />
  </ClayCard>
</ClayStage>`,
  }),

  'cute-kit': d({
    propos: 'Un écran de jeu complet : six teintes, jauges pilotables, cases cliquables et modale.',
    Rendu: DemoCute,
    code: `<CutePanel titre="Aventurier" teinte="creme">
  <CuteBar valeur={vie} teinte="rouge" libelle="Points de vie" segments={5} />
  <CuteSlot quantite={3} libelle="Clé rouillée" onClick={choisir}>🗝</CuteSlot>
</CutePanel>

<CuteButton teinte="bleu" taille="grand" onClick={jouer}>Jouer</CuteButton>
<CuteIconButton teinte="menthe" libelle="Réglages">⚙</CuteIconButton>`,
  }),

  'xp-kit': d({
    propos: 'Un bureau qui marche : réduire, fermer, rouvrir, champ creusé et fenêtre au second plan.',
    Rendu: DemoXp,
    code: `<XpDesktop className="flex h-96 flex-col">
  <div className="min-h-0 flex-1 p-6">
    <XpWindow titre="Poste de travail" actif={actif}
      onReduire={reduire} onAgrandir={() => {}} onFermer={fermer}>
      <XpTaskPanel titre="Gestion du système"><span>Informations</span></XpTaskPanel>
      <XpField label="Rechercher" value={q} onChange={(e) => setQ(e.target.value)} />
      <XpButton>Ouvrir</XpButton>
    </XpWindow>
  </div>
  <XpTaskbar heure="10:23" taches={[{ cle: 'poste', libelle: 'Poste de travail', actif: true }]} />
</XpDesktop>`,
  }),
};
