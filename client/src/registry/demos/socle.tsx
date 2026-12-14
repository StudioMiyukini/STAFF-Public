import { useState } from 'react';
import { Boxes, Gauge, Layers, Rocket, Shield } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AuroraBackground } from '@/registry/components/aurora-background';
import { GridPattern } from '@/registry/components/grid-pattern';
import { BentoGrid, BentoTile } from '@/registry/components/bento-grid';
import { SpotlightCard } from '@/registry/components/spotlight-card';
import { Marquee } from '@/registry/components/marquee';
import { StickyNav } from '@/registry/components/sticky-nav';
import { ScrollProgress } from '@/registry/components/scroll-progress';
import { Breadcrumb } from '@/registry/components/breadcrumb';
import { Pagination } from '@/registry/components/pagination';
import { Tabs } from '@/registry/components/tabs';
import { Accordion } from '@/registry/components/accordion';
import { AnimatedBorder } from '@/registry/components/animated-border';
import { Barre, BoutonDemo, Case, Curseur, Note, Pile, Segmente, Surface, d, type Demo } from './atelier';

/* -------------------------------------------------------------------------- */
/* cn                                                                          */
/* -------------------------------------------------------------------------- */

const PAIRES = [
  { base: 'px-2 py-1 bg-sky-500', ajout: 'bg-violet-500', quoi: 'la couleur de fond' },
  { base: 'rounded-md p-4', ajout: 'p-8', quoi: 'l’espacement' },
  { base: 'text-sm text-white/50', ajout: 'text-white', quoi: 'la couleur du texte' },
];

function DemoCn() {
  return (
    <Pile>
      <Surface>
        <div className="flex flex-col gap-3">
          {PAIRES.map((p) => (
            <div key={p.base} className="grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
              <code className="min-w-0 break-words font-mono text-[12px] text-white/55">
                cn(<span className="text-sky-300">"{p.base}"</span>, <span className="text-violet-300">"{p.ajout}"</span>)
              </code>
              <code className="justify-self-start rounded bg-black/50 px-2 py-1 font-mono text-[12px] text-emerald-300">
                {cn(p.base, p.ajout)}
              </code>
            </div>
          ))}
        </div>
      </Surface>
      <Note>
        La classe de gauche disparaît quand celle de droite touche à la même propriété : {PAIRES.map((p) => p.quoi).join(', ')}.
        Une simple concaténation garderait les deux, et c’est alors l’ordre du fichier CSS qui déciderait, pas vous.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* aurora-background                                                           */
/* -------------------------------------------------------------------------- */

const PALETTES = {
  violet: ['#8b5cf6', '#06b6d4'],
  braise: ['#f97316', '#dc2626'],
  foret: ['#10b981', '#0ea5e9'],
  prune: ['#a855f7', '#ec4899'],
} as const;

function DemoAurora() {
  const [palette, setPalette] = useState<keyof typeof PALETTES>('violet');
  const [grille, setGrille] = useState(true);

  return (
    <Pile>
      <Barre>
        <Segmente
          libelle="Palette"
          valeur={palette}
          onChange={setPalette}
          options={[{ valeur: 'violet' }, { valeur: 'braise' }, { valeur: 'foret' }, { valeur: 'prune' }] as const}
        />
        <Case libelle="Grille superposée" actif={grille} onChange={setGrille} />
      </Barre>
      <AuroraBackground
        couleurs={[...PALETTES[palette]]}
        grille={grille}
        className="rounded-2xl border border-white/10 px-6 py-16 sm:py-24"
      >
        <div className="mx-auto max-w-2xl">
          <h3 className="text-[clamp(1.6rem,5vw,2.6rem)] font-extrabold leading-tight tracking-tight">
            Le fond ne vole pas la vedette au texte.
          </h3>
          <p className="mt-4 text-[14px] leading-relaxed text-white/60">
            Deux halos en dégradé radial, animés très lentement. Rien n’est peint sur un canevas et aucune image
            n’est chargée : c’est du CSS, donc la page reste légère et le fond suit la taille de l’écran.
          </p>
        </div>
      </AuroraBackground>
      <Note>
        L’animation dure une minute par cycle, précisément pour qu’on ne la remarque pas. Sous
        <code className="mx-1 font-mono text-white/60">prefers-reduced-motion</code> elle s’arrête et le dégradé
        reste — l’esthétique ne dépend pas du mouvement.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* grid-pattern                                                                */
/* -------------------------------------------------------------------------- */

function DemoGrille() {
  const [maille, setMaille] = useState(32);
  const [opacite, setOpacite] = useState(0.35);
  const [masque, setMasque] = useState<'aucun' | 'centre' | 'haut'>('centre');

  const masques = {
    aucun: undefined,
    centre: 'radial-gradient(60% 60% at 50% 50%, #000 30%, transparent 100%)',
    haut: 'linear-gradient(180deg, #000 0%, transparent 85%)',
  };

  return (
    <Pile>
      <Barre>
        <Curseur libelle="Maille" valeur={maille} min={8} max={96} pas={4} suffixe="px" onChange={setMaille} />
        <Curseur libelle="Opacité" valeur={opacite} min={0.05} max={1} pas={0.05} onChange={setOpacite} />
        <Segmente
          libelle="Fondu"
          valeur={masque}
          onChange={setMasque}
          options={[{ valeur: 'aucun' }, { valeur: 'centre' }, { valeur: 'haut' }] as const}
        />
      </Barre>
      <Surface sansPadding className="relative h-72">
        <GridPattern maille={maille} opacite={opacite} masque={masques[masque]} />
        <div className="relative grid h-full place-items-center px-6 text-center">
          <p className="max-w-sm text-[14px] leading-relaxed text-white/60">
            Le fondu est ce qui sépare une texture d’un papier millimétré : sans lui, la grille bute sur les bords
            et attire l’œil là où il n’y a rien à voir.
          </p>
        </div>
      </Surface>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* bento-grid                                                                  */
/* -------------------------------------------------------------------------- */

function DemoBento() {
  return (
    <Pile>
      <BentoGrid>
        <BentoTile
          colonnes={2}
          rangees={2}
          titre="Registre statique"
          description="Des fichiers JSON servis tels quels. Aucun service à maintenir, aucune limite quotidienne."
          icone={<Boxes className="size-4" />}
        >
          <div className="mt-4 rounded-lg border border-white/10 bg-black/40 p-3 font-mono text-[11.5px] text-white/60">
            GET /r/index.json → 200
            <br />
            GET /r/aurora-background.json → 200
          </div>
        </BentoTile>
        <BentoTile titre="Accessible" description="Clavier, ARIA, mouvement réduit." icone={<Shield className="size-4" />} />
        <BentoTile titre="Léger" description="Pas de moteur d’animation embarqué." icone={<Gauge className="size-4" />} />
        <BentoTile
          colonnes={2}
          titre="Tailwind v4"
          description="Les variantes passent par les classes, pas par un thème parallèle."
          icone={<Layers className="size-4" />}
        />
        <BentoTile titre="Vôtre" description="Le code arrive chez vous, vous l’éditez." icone={<Rocket className="size-4" />} />
      </BentoGrid>
      <Note>
        Rétrécissez la fenêtre : les tuiles larges redeviennent des tuiles simples. Une mosaïque qui garde ses
        empans sur téléphone produit des colonnes de deux caractères de large.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* spotlight-card                                                              */
/* -------------------------------------------------------------------------- */

function DemoSpotlight() {
  const [couleur, setCouleur] = useState<'violet' | 'cyan' | 'ambre'>('violet');
  const [rayon, setRayon] = useState(280);
  const teintes = { violet: 'rgba(139,92,246,.28)', cyan: 'rgba(6,182,212,.28)', ambre: 'rgba(245,158,11,.26)' };

  return (
    <Pile>
      <Barre>
        <Segmente
          libelle="Teinte"
          valeur={couleur}
          onChange={setCouleur}
          options={[{ valeur: 'violet' }, { valeur: 'cyan' }, { valeur: 'ambre' }] as const}
        />
        <Curseur libelle="Rayon" valeur={rayon} min={120} max={520} pas={20} suffixe="px" onChange={setRayon} />
      </Barre>
      <div className="grid gap-4 sm:grid-cols-3">
        {['Sauvegarde', 'Supervision', 'Déploiement'].map((t) => (
          <SpotlightCard key={t} couleur={teintes[couleur]} rayon={rayon} className="p-5">
            <h4 className="text-[15px] font-semibold text-white">{t}</h4>
            <p className="mt-2 text-[13px] leading-relaxed text-white/55">
              Passez la souris : le halo suit le pointeur, carte par carte.
            </p>
          </SpotlightCard>
        ))}
      </div>
      <Note>
        La position du pointeur est écrite dans deux variables CSS, pas dans l’état React. Le halo suit donc à la
        fréquence de l’écran sans déclencher un seul rendu — c’est ce qui permet d’en aligner trente sans
        que la page rame.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* marquee                                                                     */
/* -------------------------------------------------------------------------- */

const LOGOS = ['PostgreSQL', 'Cloudflare', 'Debian', 'Proxmox', 'Traefik', 'Grafana', 'Redis', 'Caddy'];

function DemoMarquee() {
  const [vitesse, setVitesse] = useState(28);
  const [inverse, setInverse] = useState(false);
  const [pause, setPause] = useState(true);

  return (
    <Pile>
      <Barre>
        <Curseur libelle="Durée du cycle" valeur={vitesse} min={6} max={60} pas={2} suffixe="s" onChange={setVitesse} />
        <Case libelle="Sens inverse" actif={inverse} onChange={setInverse} />
        <Case libelle="Pause au survol" actif={pause} onChange={setPause} />
      </Barre>
      <Surface sansPadding className="py-6">
        <Marquee vitesse={vitesse} inverse={inverse} pauseAuSurvol={pause}>
          {LOGOS.map((l) => (
            <span key={l} className="mx-4 rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-[13px] text-white/65">
              {l}
            </span>
          ))}
        </Marquee>
      </Surface>
      <Note>
        Le contenu est dupliqué et la translation s’arrête à exactement la moitié : c’est ce qui rend la
        boucle invisible. Le second exemplaire est masqué aux lecteurs d’écran, sinon la liste serait annoncée deux
        fois.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* sticky-nav                                                                  */
/* -------------------------------------------------------------------------- */

function DemoStickyNav() {
  return (
    <Pile>
      <Surface sansPadding className="h-[26rem] overflow-y-auto">
        <StickyNav
          marque={<span className="font-semibold">Atelier</span>}
          liens={[
            { libelle: 'Accueil', href: '#', actif: true },
            { libelle: 'Services', href: '#' },
            { libelle: 'Réalisations', href: '#' },
            { libelle: 'Tarifs', href: '#' },
            { libelle: 'Journal', href: '#' },
            { libelle: 'Contact', href: '#' },
          ]}
          actions={<BoutonDemo ton="accent">Devis</BoutonDemo>}
        />
        <div className="space-y-4 p-6">
          {Array.from({ length: 8 }, (_, i) => (
            <p key={i} className="text-[13.5px] leading-relaxed text-white/50">
              Section {i + 1}. Faites défiler ce cadre : la barre reste en haut et se compacte. Sous 640 px de large,
              les six liens passent dans un tiroir plutôt que de déborder.
            </p>
          ))}
        </div>
      </Surface>
      <Note>
        Six entrées, c’est le seuil où une rangée horizontale casse sur téléphone. Le tiroir se ferme sur
        <kbd className="mx-1 rounded border border-white/15 px-1 font-mono text-[11px]">Échap</kbd> et rend le focus au
        bouton qui l’a ouvert.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* scroll-progress                                                             */
/* -------------------------------------------------------------------------- */

function DemoScrollProgress() {
  const [epaisseur, setEpaisseur] = useState(3);
  const [couleur, setCouleur] = useState<'degrade' | 'emeraude' | 'ambre'>('degrade');
  const couleurs = {
    degrade: 'linear-gradient(90deg,#8b5cf6,#06b6d4)',
    emeraude: '#10b981',
    ambre: '#f59e0b',
  };

  return (
    <Pile>
      <ScrollProgress epaisseur={epaisseur} couleur={couleurs[couleur]} />
      <Barre>
        <Curseur libelle="Épaisseur" valeur={epaisseur} min={1} max={10} suffixe="px" onChange={setEpaisseur} />
        <Segmente
          libelle="Couleur"
          valeur={couleur}
          onChange={setCouleur}
          options={[{ valeur: 'degrade', texte: 'dégradé' }, { valeur: 'emeraude' }, { valeur: 'ambre' }] as const}
        />
      </Barre>
      <Surface>
        <p className="text-[14px] leading-relaxed text-white/60">
          La barre est tout en haut de <em>cette page</em> — faites défiler et regardez-la se remplir. Elle mesure la
          progression sur <code className="font-mono text-white/75">scrollHeight − innerHeight</code>, c’est-à-dire
          la hauteur réellement parcourable, et non la hauteur totale : sur ce second calcul la barre n’atteindrait
          jamais 100 % et la page paraîtrait inachevée.
        </p>
      </Surface>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* breadcrumb                                                                  */
/* -------------------------------------------------------------------------- */

function DemoBreadcrumb() {
  const [profondeur, setProfondeur] = useState(4);
  // Les ancêtres, puis la page courante — qui n'a jamais de lien.
  const ancetres = [
    { libelle: 'Accueil', href: '#' },
    { libelle: 'Documentation', href: '#' },
    { libelle: 'Composants', href: '#' },
    { libelle: 'Navigation', href: '#' },
  ];
  const miettes = [...ancetres.slice(0, profondeur - 1), { libelle: 'Fil d’Ariane' }];

  return (
    <Pile>
      <Barre>
        <Curseur libelle="Profondeur" valeur={profondeur} min={2} max={5} onChange={setProfondeur} />
      </Barre>
      <Surface>
        <Breadcrumb miettes={miettes} />
      </Surface>
      <Note>
        Le dernier élément n’est pas un lien — cliquer sur la page où l’on est déjà n’a pas de sens — et
        porte <code className="mx-1 font-mono text-white/60">aria-current="page"</code>, qui est ce qu’un lecteur
        d’écran annonce réellement.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* pagination                                                                  */
/* -------------------------------------------------------------------------- */

function DemoPagination() {
  const [page, setPage] = useState(7);
  const [total, setTotal] = useState(24);

  return (
    <Pile>
      <Barre>
        <Curseur libelle="Nombre de pages" valeur={total} min={1} max={99} onChange={(v) => { setTotal(v); setPage((p) => Math.min(p, v)); }} />
      </Barre>
      <Surface>
        <Pagination page={page} total={total} onChange={setPage} />
        <p className="mt-5 text-[13px] text-white/45">
          Page <span className="font-mono text-white/75">{page}</span> sur {total}.
        </p>
      </Surface>
      <Note>
        Poussez le curseur à 1 : la pagination disparaît au lieu d’afficher un « 1 » seul et inerte. Poussez-le à
        99 : les numéros se replient autour de la page courante avec des ellipses, la largeur reste stable.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* tabs                                                                        */
/* -------------------------------------------------------------------------- */

function DemoTabs() {
  return (
    <Pile>
      <Surface>
        <Tabs
          onglets={[
            {
              cle: 'apercu',
              libelle: 'Aperçu',
              contenu: (
                <p className="text-[13.5px] leading-relaxed text-white/60">
                  Cliquez sur un onglet, puis servez-vous des flèches gauche et droite. Le focus reste sur la rangée et
                  la sélection suit : c’est le comportement attendu, et celui que la plupart des implémentations
                  maison oublient.
                </p>
              ),
            },
            {
              cle: 'clavier',
              libelle: 'Clavier',
              contenu: (
                <ul className="space-y-1.5 text-[13.5px] text-white/60">
                  <li>← → — onglet précédent, suivant, en boucle</li>
                  <li>Origine / Fin — premier et dernier</li>
                  <li>Tabulation — sort de la rangée et entre dans le contenu</li>
                </ul>
              ),
            },
            { cle: 'archive', libelle: 'Archives', contenu: <p>Vide.</p>, desactive: true },
            {
              cle: 'notes',
              libelle: 'Notes',
              contenu: (
                <p className="text-[13.5px] leading-relaxed text-white/60">
                  Un seul onglet est atteignable à la tabulation — le « tabindex glissant ». Sans lui, une barre de dix
                  onglets impose dix tabulations avant d’atteindre le contenu.
                </p>
              ),
            },
          ]}
        />
      </Surface>
      <Note>L’onglet « Archives » est désactivé : les flèches l’enjambent au lieu de s’y arrêter.</Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* accordion                                                                   */
/* -------------------------------------------------------------------------- */

function DemoAccordion() {
  const [exclusif, setExclusif] = useState(false);
  const panneaux = [
    { cle: 'a', titre: 'Faut-il un compte ?', contenu: 'Non. Le registre est une poignée de fichiers JSON servis en statique.', ouvertParDefaut: true },
    { cle: 'b', titre: 'Et si je modifie le code ?', contenu: 'C’est prévu : la CLI copie le fichier chez vous, il vous appartient.' },
    { cle: 'c', titre: 'Quelles dépendances ?', contenu: 'React, Tailwind v4, et lucide-react pour les icônes. Rien d’autre.' },
  ];

  return (
    <Pile>
      <Barre>
        <Case libelle="Un seul panneau ouvert à la fois" actif={exclusif} onChange={setExclusif} />
      </Barre>
      <Surface>
        <Accordion key={String(exclusif)} panneaux={panneaux} exclusif={exclusif} />
      </Surface>
      <Note>
        Bâti sur <code className="mx-1 font-mono text-white/60">&lt;details&gt;</code> : la recherche du navigateur
        trouve le texte des panneaux fermés et les ouvre. Une version en <code className="mx-1 font-mono text-white/60">display:none</code>
        rend ce contenu introuvable, y compris à l’impression.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */
/* animated-border                                                             */
/* -------------------------------------------------------------------------- */

const BORDS = [
  { v: 'coins', quoi: 'Quatre équerres qui s’allongent', quand: 'survol' },
  { v: 'trace', quoi: 'Le trait fait le tour', quand: 'survol' },
  { v: 'rideau', quoi: 'Tout s’ouvre depuis le centre', quand: 'survol' },
  { v: 'accent', quoi: 'Barre verticale à gauche', quand: 'survol' },
  { v: 'epaisseur', quoi: 'L’anneau épaissit', quand: 'survol' },
  { v: 'conique', quoi: 'Dégradé en rotation', quand: 'continu' },
  { v: 'pointille', quoi: 'Tirets qui défilent', quand: 'continu' },
  { v: 'pulsation', quoi: 'L’anneau respire', quand: 'continu' },
] as const;

function DemoBordAnime() {
  const [couleur, setCouleur] = useState<'violet' | 'cyan' | 'ambre' | 'rose'>('violet');
  const [epaisseur, setEpaisseur] = useState(1);
  const [rayon, setRayon] = useState(14);
  const [lueur, setLueur] = useState(false);
  const teintes = { violet: '#8b5cf6', cyan: '#06b6d4', ambre: '#f59e0b', rose: '#ec4899' };

  return (
    <Pile>
      <Barre>
        <Segmente
          libelle="Teinte"
          valeur={couleur}
          onChange={setCouleur}
          options={[{ valeur: 'violet' }, { valeur: 'cyan' }, { valeur: 'ambre' }, { valeur: 'rose' }] as const}
        />
        <Curseur libelle="Épaisseur" valeur={epaisseur} min={1} max={4} suffixe="px" onChange={setEpaisseur} />
        <Curseur libelle="Rayon" valeur={rayon} min={0} max={32} pas={2} suffixe="px" onChange={setRayon} />
        <Case libelle="Halo" actif={lueur} onChange={setLueur} />
      </Barre>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {BORDS.map((b) => (
          <AnimatedBorder
            key={b.v}
            variante={b.v}
            couleur={teintes[couleur]}
            couleurSecondaire={couleur === 'violet' ? '#06b6d4' : '#8b5cf6'}
            epaisseur={epaisseur}
            rayon={rayon}
            lueur={lueur}
            className="h-32"
          >
            <button
              type="button"
              /* Un liseré au repos : sans lui, les variantes de survol donnent
                 des cartes sans contour et la grille paraît cassée. */
              className="flex h-full w-full flex-col justify-between bg-white/[0.02] p-4 text-left focus:outline-none"
              style={{ borderRadius: rayon, boxShadow: 'inset 0 0 0 1px rgba(255,255,255,.07)' }}
            >
              <span className="font-mono text-[12px] text-white/80">{b.v}</span>
              <span>
                <span className="block text-[12.5px] leading-snug text-white/50">{b.quoi}</span>
                <span className="mt-1 block text-[11px] uppercase tracking-wide text-white/25">{b.quand}</span>
              </span>
            </button>
          </AnimatedBorder>
        ))}
      </div>

      <Note>
        Chaque carte contient un vrai bouton : tabulez au lieu de survoler, les cinq effets de survol se déclenchent
        aussi. C’est le défaut du genre — au clavier ou au doigt, un effet en <code className="mx-1 font-mono text-white/60">:hover</code> seul
        n’existe pas, et avec lui disparaît l’indice « ceci est cliquable ».
      </Note>
      <Note>
        Poussez l’épaisseur à 4 sur la variante « épaisseur » : rien ne bouge autour. C’est un
        <code className="mx-1 font-mono text-white/60">box-shadow</code> en anneau, pas un
        <code className="mx-1 font-mono text-white/60">border-width</code> — ce dernier repousserait le contenu à chaque
        survol.
      </Note>
    </Pile>
  );
}

/* -------------------------------------------------------------------------- */

/*
 * @id     cmscore.demoSocle
 * @do     demontrer_composants_base
 * @role   ui
 * @layer  ui
 * @human  Démos « socle » : les composants fondamentaux (boutons, badges, champs) en situation.
 */
export const DEMOS_SOCLE: Record<string, Demo> = {
  'animated-border': d({
    propos: 'Les huit variantes côte à côte, avec teinte, épaisseur, rayon et halo réglables.',
    Rendu: DemoBordAnime,
    code: `<AnimatedBorder variante="conique" couleur="#8b5cf6" couleurSecondaire="#06b6d4" duree={4}>
  <article className="p-5">…</article>
</AnimatedBorder>

{/* Au survol ET au focus clavier, sans rien à câbler */}
<AnimatedBorder variante="coins" epaisseur={2}>
  <button className="p-4">Sélectionner</button>
</AnimatedBorder>`,
  }),

  cn: d({
    propos: 'Trois conflits de classes résolus en direct, avec le résultat affiché.',
    Rendu: DemoCn,
    code: `import { cn } from '@/lib/cn';

// La derniere classe gagne, propriete par propriete.
cn('px-2 py-1 bg-sky-500', 'bg-violet-500'); // px-2 py-1 bg-violet-500

<button className={cn('rounded px-3 py-1.5', actif && 'bg-violet-500', className)} />`,
  }),

  'aurora-background': d({
    propos: 'Quatre palettes et la grille en option, changeables à chaud.',
    Rendu: DemoAurora,
    code: `<AuroraBackground couleurs={['#8b5cf6', '#06b6d4']} grille className="px-6 py-24">
  <h1 className="text-5xl font-extrabold">Votre titre</h1>
</AuroraBackground>`,
  }),

  'grid-pattern': d({
    propos: 'Maille, opacité et fondu réglables — les trois choses qui font la différence entre une texture et un papier millimétré.',
    Rendu: DemoGrille,
    code: `<div className="relative">
  <GridPattern maille={32} opacite={0.35}
    masque="radial-gradient(60% 60% at 50% 50%, #000 30%, transparent 100%)" />
  <div className="relative">…</div>
</div>`,
  }),

  'bento-grid': d({
    propos: 'Une mosaïque complète, avec une tuile double et une tuile haute.',
    Rendu: DemoBento,
    code: `<BentoGrid>
  <BentoTile colonnes={2} rangees={2} titre="Registre" description="…" icone={<Boxes />}>
    <div>contenu libre</div>
  </BentoTile>
  <BentoTile titre="Accessible" description="…" />
</BentoGrid>`,
  }),

  'spotlight-card': d({
    propos: 'Trois cartes côte à côte : le halo est indépendant sur chacune.',
    Rendu: DemoSpotlight,
    code: `<SpotlightCard couleur="rgba(139,92,246,.28)" rayon={280} className="p-5">
  <h3>Sauvegarde</h3>
  <p>Le halo suit le pointeur.</p>
</SpotlightCard>`,
  }),

  marquee: d({
    propos: 'Vitesse, sens et pause au survol : les trois réglages qui décident si le défilement irrite ou non.',
    Rendu: DemoMarquee,
    code: `<Marquee vitesse={28} pauseAuSurvol>
  {logos.map((l) => <span key={l} className="mx-4">{l}</span>)}
</Marquee>`,
  }),

  'sticky-nav': d({
    propos: 'Six liens dans un cadre défilant : la barre se compacte, et le tiroir prend le relais en dessous de 640 px.',
    Rendu: DemoStickyNav,
    code: `<StickyNav
  marque={<a href="/">Atelier</a>}
  liens={[{ libelle: 'Accueil', href: '#', actif: true }, { libelle: 'Contact', href: '#contact' }]}
  actions={<button>Devis</button>}
/>`,
  }),

  'scroll-progress': d({
    propos: 'La barre est branchée sur cette page : faites défiler pour la voir se remplir.',
    Rendu: DemoScrollProgress,
    code: `<ScrollProgress epaisseur={3} couleur="linear-gradient(90deg,#8b5cf6,#06b6d4)" />`,
  }),

  breadcrumb: d({
    propos: 'Profondeur variable, pour voir le repli et la marque de page courante.',
    Rendu: DemoBreadcrumb,
    code: `<Breadcrumb miettes={[
  { libelle: 'Accueil', href: '/' },
  { libelle: 'Composants', href: '/composants' },
  { libelle: 'Fil d’Ariane' }, // sans href : c'est la page courante
]} />`,
  }),

  pagination: d({
    propos: 'De 1 à 99 pages : le repli en ellipses et le cas limite de la page unique.',
    Rendu: DemoPagination,
    code: `const [page, setPage] = useState(1);

<Pagination page={page} total={24} onChange={setPage} />`,
  }),

  tabs: d({
    propos: 'Quatre onglets dont un désactivé — essayez les flèches et la touche Fin.',
    Rendu: DemoTabs,
    code: `<Tabs onglets={[
  { cle: 'apercu', libelle: 'Aperçu', contenu: <Apercu /> },
  { cle: 'code', libelle: 'Code', contenu: <Code /> },
  { cle: 'vieux', libelle: 'Archives', contenu: null, desactive: true },
]} />`,
  }),

  accordion: d({
    propos: 'Bascule entre panneaux indépendants et panneau unique.',
    Rendu: DemoAccordion,
    code: `<Accordion exclusif panneaux={[
  { cle: 'a', titre: 'Faut-il un compte ?', contenu: 'Non.', ouvertParDefaut: true },
  { cle: 'b', titre: 'Et si je modifie le code ?', contenu: 'C’est prévu.' },
]} />`,
  }),
};
