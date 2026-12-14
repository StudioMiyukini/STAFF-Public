/*
 * @id     cmscore.registry_components_rpg_kit
 * @do     definir_types_element
 * @role   donnee
 * @layer  ui
 * @human  client — module « rpg-kit ».
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Kit RPG fantaisie — l'interface des jeux d'aventure en monde ouvert.
 *
 * ---------------------------------------------------------------------------
 * Ce que ce kit est, et n'est pas
 * ---------------------------------------------------------------------------
 * Il reprend un genre : parchemin bleuté, cartouches d'or aux angles, cartes de
 * rareté, pastilles élémentaires. Le genre est largement partagé et une
 * esthétique ne se protège pas.
 *
 * Ce qui se protège a été écarté : aucun nom d'univers, aucun nom d'élément
 * propre à un jeu, aucun personnage, aucune icône, aucun logo. Les éléments
 * portent leur nom français — feu, eau, foudre, glace, vent, terre, nature —
 * et chaque ornement est calculé en CSS. Il n'y a pas une seule image dans ce
 * fichier.
 *
 * ---------------------------------------------------------------------------
 * Les trois recettes
 * ---------------------------------------------------------------------------
 *   • **le cartouche d'angle** — un L en deux bordures, plus un losange obtenu
 *     par rotation d'un carré. Un seul motif, pivoté de 90° quatre fois : le
 *     coin haut-gauche devient le coin haut-droit sans qu'on redessine rien ;
 *   • **la carte de rareté** — un dégradé diagonal *sous* un halo radial. C'est
 *     le halo, et non le dégradé, qui fait le prestige : il concentre la
 *     lumière derrière le sujet au lieu d'éclairer la carte uniformément ;
 *   • **l'étoile** — un `clip-path` à dix points. Pas une police d'icônes, pas
 *     un SVG externe : une forme géométrique, donc nette et recolorable.
 *
 * ---------------------------------------------------------------------------
 * Le défaut du genre, et ce qu'on en fait
 * ---------------------------------------------------------------------------
 * Ces interfaces codent l'élément par la **couleur seule**. Sept teintes dont
 * plusieurs voisines — un feu orangé et une terre dorée, un vent turquoise et
 * une glace cyan — deviennent indistinguables pour une partie des joueurs.
 *
 * Chaque élément porte donc ici une **forme** propre en plus de sa teinte, et
 * son nom en attribut accessible. La couleur devient un renfort, pas le seul
 * porteur de l'information.
 */

/* -------------------------------------------------------------------------- */

export type Element = 'feu' | 'eau' | 'foudre' | 'glace' | 'vent' | 'terre' | 'nature';

/**
 * Chaque élément : une teinte ET une forme.
 *
 * `forme` est un `clip-path`. C'est ce qui permet de distinguer feu et terre
 * sans compter sur la seule différence entre un orangé et un doré.
 */
const ELEMENTS: Record<Element, { teinte: string; forme: string; glyphe: string }> = {
  feu: { teinte: '#ef7938', glyphe: '▲', forme: 'polygon(50% 0%, 100% 100%, 0% 100%)' },
  eau: { teinte: '#4cc2f1', glyphe: '●', forme: 'circle(50%)' },
  foudre: { teinte: '#b08fe0', glyphe: '◆', forme: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)' },
  glace: { teinte: '#7ad9e6', glyphe: '✦', forme: 'polygon(50% 0%, 62% 38%, 100% 50%, 62% 62%, 50% 100%, 38% 62%, 0% 50%, 38% 38%)' },
  vent: { teinte: '#6dd9b0', glyphe: '❯', forme: 'polygon(0% 0%, 100% 50%, 0% 100%, 26% 50%)' },
  terre: { teinte: '#ecc456', glyphe: '■', forme: 'polygon(14% 0%, 86% 0%, 100% 100%, 0% 100%)' },
  nature: { teinte: '#a5c83b', glyphe: '❖', forme: 'polygon(50% 0%, 100% 30%, 82% 100%, 18% 100%, 0% 30%)' },
};

export type Rarete = 3 | 4 | 5;

const RARETES: Record<Rarete, { fond: string; halo: string; or: string }> = {
  3: { fond: 'linear-gradient(160deg,#3f6c8f 0%,#5c9bc4 100%)', halo: 'rgba(150,205,240,.55)', or: '#9dc4dd' },
  4: { fond: 'linear-gradient(160deg,#5b4a92 0%,#9c7fd4 100%)', halo: 'rgba(190,160,240,.55)', or: '#c3aef0' },
  5: { fond: 'linear-gradient(160deg,#9a5f2f 0%,#d0a458 100%)', halo: 'rgba(255,215,140,.6)', or: '#f0d493' },
};

const OR = '#d3bc8e';
const ENCRE = '#4a5366';

export function RpgStyles() {
  useStyles('operateur-rpg', `
/* La couleur du texte appartient a la SURFACE, pas a la classe de base.
   Sinon chaque composant imbrique — une ligne de statistique, un separateur —
   reimpose l'encre sombre et l'ecrase le panneau de nuit qui le contient :
   mesure a 2,06:1 avant correction, la ou le minimum est 4,5. */
.rpg {
  --or: ${OR};
  --encre: ${ENCRE};
  color: inherit;
  font-family: var(--rpg-police, "Iowan Old Style", Georgia, "Times New Roman", serif);
}
.rpg-parchemin {
  background: linear-gradient(180deg,#f4efe3 0%,#e6ddc9 100%);
  border: 1px solid var(--or);
  box-shadow: inset 0 0 0 3px rgba(211,188,142,.35), 0 10px 30px rgba(30,36,52,.28);
  color: var(--encre);
}
.rpg-nuit {
  background: linear-gradient(180deg,#2a3350 0%,#1b2138 100%);
  border: 1px solid rgba(211,188,142,.55);
  box-shadow: inset 0 0 0 3px rgba(211,188,142,.16), 0 10px 30px rgba(8,10,20,.5);
  color: #e8e2d4;
}

/* Le cartouche : un L et un losange, pivotes quatre fois. */
.rpg-coin { position: absolute; width: 20px; height: 20px; pointer-events: none; }
.rpg-coin::before {
  content: ""; position: absolute; inset: 0;
  border-top: 2px solid var(--or); border-left: 2px solid var(--or);
}
.rpg-coin::after {
  content: ""; position: absolute; top: -4px; left: -4px;
  width: 7px; height: 7px; background: var(--or); rotate: 45deg;
}
.rpg-coin-hg { top: 5px; left: 5px; }
.rpg-coin-hd { top: 5px; right: 5px; rotate: 90deg; }
.rpg-coin-bd { bottom: 5px; right: 5px; rotate: 180deg; }
.rpg-coin-bg { bottom: 5px; left: 5px; rotate: 270deg; }

/* Le bouton : liseré d'or, remplissage sombre, et un reflet qui balaie. */
.rpg-bouton {
  position: relative; overflow: hidden;
  border: 1px solid var(--or);
  box-shadow: inset 0 0 0 1px rgba(255,255,255,.12), 0 4px 14px rgba(20,26,42,.35);
  transition: filter .18s ease, translate .18s ease;
}
.rpg-bouton::after {
  content: ""; position: absolute; inset: 0; translate: -120% 0;
  background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.32) 50%, transparent 70%);
  transition: translate .55s ease;
}
.rpg-bouton:hover:not(:disabled)::after, .rpg-bouton:focus-visible::after { translate: 120% 0; }
.rpg-bouton:hover:not(:disabled) { filter: brightness(1.08); }
.rpg-bouton:active:not(:disabled) { translate: 0 1px; }
.rpg-bouton:focus-visible { outline: 2px solid #fff; outline-offset: 2px; }

/* L'etoile : une forme geometrique, pas une police d'icones.

   Le contour sombre n'est pas decoratif. L'or de l'etoile contre le parchemin
   tombe a 1,18:1 — mesure — la ou un objet graphique porteur d'information
   demande 3:1. Le liseré rend le bord lisible sur fond clair ; sur le panneau
   de nuit il ne se voit pas, et ne coute donc rien. */
.rpg-etoile {
  display: inline-block; width: 1em; height: 1em; background: currentColor;
  clip-path: polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%);
  filter:
    drop-shadow(0 0 .6px rgba(58,42,10,.85))
    drop-shadow(0 0 1.4px rgba(58,42,10,.55));
}

/* Le halo derriere le sujet : c'est lui qui fait le prestige, pas le degrade. */
.rpg-halo::before {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(58% 46% at 50% 62%, var(--rpg-halo), transparent 72%);
}

.rpg-filet {
  height: 1px; background: linear-gradient(90deg, transparent, var(--or) 22%, var(--or) 78%, transparent);
}
.rpg-losange { width: 7px; height: 7px; background: var(--or); rotate: 45deg; }

@media (prefers-reduced-motion: reduce) {
  .rpg-bouton, .rpg-bouton::after { transition: none; }
  .rpg-bouton::after { display: none; }
}

/* Pastille de niveau — chiffre lisible sur bandeau clair OU sombre. */
.rpg-niveau {
  background: rgba(8,10,20,.5);
  border: 1px solid rgba(211,188,142,.5);
  color: #f2e8d2;
}

/* L'embleme de talent : un disque sombre, un halo de la teinte elementaire,
   un cadre d'or. Le halo — pas l'aplat — porte l'element. */
.rpg-embleme {
  position: relative; display: grid; place-items: center; border-radius: 9999px;
  border: 2px solid var(--or); background: #1b2138;
  box-shadow: inset 0 0 0 2px rgba(10,12,24,.55), 0 5px 14px rgba(8,10,20,.5);
}
.rpg-embleme::before {
  content: ""; position: absolute; inset: 2px; border-radius: inherit; pointer-events: none;
  background: radial-gradient(62% 62% at 50% 40%, var(--rpg-emb, #8899aa), transparent 72%);
}
.rpg-embleme > span { position: relative; }

/* Le menu facon pause : des entrees a cadre d'or, la selection en relief.
   L'etat actif ne repose pas sur la seule couleur — l'entree se decale, prend
   un lisere a gauche, et porte aria-current pour les lecteurs d'ecran. */
.rpg-menu { display: flex; flex-direction: column; gap: 6px; }
.rpg-menu-item {
  position: relative; display: flex; align-items: center; gap: 12px;
  width: 100%; text-align: left; padding: 10px 14px; border-radius: 4px;
  border: 1px solid rgba(211,188,142,.28);
  background: linear-gradient(180deg, rgba(56,65,95,.55), rgba(27,33,56,.6));
  color: #e8e2d4; letter-spacing: .04em; outline: none;
  transition: translate .16s ease, filter .16s ease, background .16s ease;
}
.rpg-menu-item:hover { filter: brightness(1.1); translate: 3px 0; }
.rpg-menu-item:focus-visible { outline: 2px solid #f0d493; outline-offset: 2px; }
.rpg-menu-item[aria-current="true"] {
  translate: 6px 0;
  background: linear-gradient(180deg,#e9d2a0,#c9a86a);
  border-color: var(--or); color: #3b3524; font-weight: 600;
  box-shadow: -3px 0 0 0 var(--or), 0 4px 14px rgba(20,26,42,.4);
}
.rpg-menu-glyphe {
  display: grid; place-items: center; width: 30px; height: 30px; flex: none;
  border: 1px solid rgba(211,188,142,.45); border-radius: 3px; rotate: 45deg;
}
.rpg-menu-glyphe > span { rotate: -45deg; font-size: 15px; line-height: 1; }
.rpg-menu-item[aria-current="true"] .rpg-menu-glyphe {
  border-color: rgba(59,53,36,.5); background: rgba(255,255,255,.28);
}
.rpg-menu-badge {
  margin-left: auto; min-width: 20px; height: 20px; padding: 0 6px; border-radius: 9999px;
  display: grid; place-items: center; font-size: 11px; font-weight: 700;
  background: #c1443c; color: #fff;
}
@media (prefers-reduced-motion: reduce) {
  .rpg-menu-item { transition: none; }
}
`);
  return null;
}

/* -------------------------------------------------------------------------- */

export function RpgPanel({
  children,
  titre,
  variante = 'parchemin',
  className,
}: {
  children?: ReactNode;
  titre?: ReactNode;
  variante?: 'parchemin' | 'nuit';
  className?: string;
}) {
  return (
    <div className={cn('rpg relative rounded-sm p-6', variante === 'nuit' ? 'rpg-nuit' : 'rpg-parchemin', className)}>
      <RpgStyles />
      <span aria-hidden className="rpg-coin rpg-coin-hg" />
      <span aria-hidden className="rpg-coin rpg-coin-hd" />
      <span aria-hidden className="rpg-coin rpg-coin-bd" />
      <span aria-hidden className="rpg-coin rpg-coin-bg" />

      {titre && (
        <header className="mb-4">
          <h3 className="text-[16px] font-semibold tracking-[0.06em]">{titre}</h3>
          <RpgDivider className="mt-2" />
        </header>
      )}
      <div className="text-[13.5px] leading-relaxed">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export function RpgDivider({ className }: { className?: string }) {
  return (
    <div className={cn('rpg flex items-center gap-2', className)} aria-hidden>
      <RpgStyles />
      <span className="rpg-filet flex-1" />
      <span className="rpg-losange shrink-0" />
      <span className="rpg-filet flex-1" />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export function RpgButton({
  children,
  ton = 'or',
  taille = 'moyen',
  pleineLargeur,
  className,
  ...props
}: {
  children: ReactNode;
  ton?: 'or' | 'nuit';
  taille?: 'petit' | 'moyen' | 'grand';
  pleineLargeur?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const tailles = {
    petit: 'px-4 py-1.5 text-[12.5px]',
    moyen: 'px-7 py-2.5 text-[14px]',
    grand: 'px-10 py-3.5 text-[16px]',
  } as const;

  return (
    <>
      <RpgStyles />
      <button
        type="button"
        {...props}
        className={cn(
          'rpg rpg-bouton rounded-full font-semibold tracking-[0.08em] outline-none',
          'disabled:cursor-not-allowed disabled:opacity-45',
          tailles[taille],
          pleineLargeur && 'w-full',
          className,
        )}
        style={
          ton === 'or'
            ? { background: 'linear-gradient(180deg,#e9d2a0 0%,#c9a86a 100%)', color: '#3b3524' }
            : { background: 'linear-gradient(180deg,#38415f 0%,#242c46 100%)', color: '#eee7d8' }
        }
      >
        {children}
      </button>
    </>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Note en étoiles.
 *
 * Les étoiles sont décoratives et masquées ; la note passe par un vrai libellé
 * accessible. Cinq formes annoncées une par une n'apprendraient rien à qui
 * écoute — « 5 étoiles sur 5 » le dit d'un coup.
 */
export function RpgStars({
  note,
  sur = 5,
  taille = 14,
  className,
}: {
  note: number;
  sur?: Rarete | number;
  taille?: number;
  className?: string;
}) {
  return (
    <span
      role="img"
      aria-label={`${note} étoile${note > 1 ? 's' : ''} sur ${sur}`}
      className={cn('rpg inline-flex items-center gap-0.5', className)}
      style={{ fontSize: taille, color: '#f5c95a' }}
    >
      <RpgStyles />
      {Array.from({ length: sur }, (_, i) => (
        <span key={i} aria-hidden className="rpg-etoile" style={{ opacity: i < note ? 1 : 0.22 }} />
      ))}
    </span>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Pastille élémentaire.
 *
 * La forme change avec l'élément, pas seulement la teinte — voir la note en
 * tête de fichier. Le nom est porté par `aria-label` : une pastille muette
 * n'existe pas pour qui n'y voit rien.
 */
export function RpgElement({
  element,
  taille = 34,
  className,
}: {
  element: Element;
  taille?: number;
  className?: string;
}) {
  const e = ELEMENTS[element];
  return (
    <span
      role="img"
      aria-label={`Élément : ${element}`}
      className={cn('rpg relative grid shrink-0 place-items-center rounded-full', className)}
      style={{
        width: taille,
        height: taille,
        background: `radial-gradient(circle at 50% 38%, ${e.teinte}, color-mix(in srgb, ${e.teinte} 45%, #10131f))`,
        boxShadow: `0 0 ${taille * 0.34}px color-mix(in srgb, ${e.teinte} 55%, transparent), inset 0 0 0 1px rgba(255,255,255,.28)`,
      }}
    >
      <RpgStyles />
      <span
        aria-hidden
        style={{
          width: taille * 0.42,
          height: taille * 0.42,
          background: '#ffffff',
          clipPath: e.forme,
          opacity: 0.92,
        }}
      />
    </span>
  );
}

/** Les éléments et leur glyphe, pour bâtir une légende. */
export const ELEMENTS_RPG = Object.entries(ELEMENTS).map(([nom, e]) => ({
  nom: nom as Element,
  teinte: e.teinte,
  glyphe: e.glyphe,
}));

/* -------------------------------------------------------------------------- */

export function RpgRarityCard({
  nom,
  rarete = 5,
  type,
  element,
  children,
  onClick,
  className,
}: {
  nom: string;
  rarete?: Rarete;
  type?: string;
  element?: Element;
  children?: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  const r = RARETES[rarete];
  const Balise = onClick ? 'button' : 'div';

  return (
    <Balise
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={cn(
        'rpg rpg-halo relative flex w-full flex-col overflow-hidden rounded-lg text-left',
        onClick && 'transition-transform hover:-translate-y-1 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f0d493] motion-reduce:transition-none',
        className,
      )}
      style={{ background: r.fond, ['--rpg-halo' as string]: r.halo, border: `1px solid ${r.or}` }}
    >
      <RpgStyles />
      {element && (
        <span className="absolute left-2 top-2 z-10">
          <RpgElement element={element} taille={26} />
        </span>
      )}

      <span className="relative z-[1] grid flex-1 place-items-center px-3 pb-2 pt-9 text-[13px] text-white/85">
        {children}
      </span>

      <span className="relative z-[1] block bg-[#e9e0cc] px-2.5 py-2" style={{ color: ENCRE }}>
        <span className="block truncate text-[13px] font-semibold" style={{ color: ENCRE }}>{nom}</span>
        <span className="mt-1 flex items-center justify-between gap-2">
          <RpgStars note={rarete} taille={11} />
          {type && <span className="truncate text-[10.5px] uppercase tracking-wide" style={{ color: '#8a8577' }}>{type}</span>}
        </span>
      </span>
    </Balise>
  );
}

/* -------------------------------------------------------------------------- */

/** Ligne de statistique — libellé à gauche, valeur à droite, bonus en vert. */
export function RpgStat({
  libelle,
  valeur,
  bonus,
  className,
}: {
  libelle: string;
  valeur: ReactNode;
  bonus?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('rpg flex items-baseline gap-3 py-1.5', className)}>
      <RpgStyles />
      <span className="text-[13px] opacity-70">{libelle}</span>
      <span className="rpg-filet mx-1 min-w-4 flex-1 self-center opacity-50" aria-hidden />
      <span className="text-[14px] font-semibold tabular-nums">{valeur}</span>
      {bonus && <span className="text-[12.5px] font-semibold tabular-nums" style={{ color: '#4f9d6a' }}>{bonus}</span>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** Le ciel de l'écran de personnage : un dégradé nocturne, aucune image. */
export function RpgStage({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div
      className={cn('relative overflow-hidden', className)}
      style={{
        background:
          'radial-gradient(90% 70% at 20% 0%, rgba(96,124,180,.35), transparent 60%), linear-gradient(180deg,#1a2136 0%,#131829 100%)',
      }}
    >
      <RpgStyles />
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Carte d'équipement — l'artefact des jeux d'aventure : un bandeau de rareté
 * qui porte la statistique principale en grand, puis les sous-statistiques, et
 * le nom du set en pied.
 *
 * La rareté n'est pas dite par la seule couleur : les étoiles l'annoncent d'un
 * libellé accessible (« 5 étoiles sur 5 »), et le halo concentre la lumière —
 * c'est lui, pas l'aplat, qui fait le prestige.
 */
export function RpgEquipmentCard({
  nom,
  emplacement,
  rarete = 5,
  niveau,
  statPrincipale,
  sousStats = [],
  element,
  onClick,
  className,
}: {
  nom: string;
  emplacement?: string;
  rarete?: Rarete;
  niveau?: number;
  statPrincipale: { libelle: string; valeur: ReactNode };
  sousStats?: { libelle: string; valeur: ReactNode }[];
  element?: Element;
  onClick?: () => void;
  className?: string;
}) {
  const r = RARETES[rarete];
  const Balise = onClick ? 'button' : 'div';
  return (
    <Balise
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={cn(
        'rpg rpg-equip rpg-nuit relative flex w-full max-w-xs flex-col overflow-hidden rounded-lg text-left',
        onClick && 'transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f0d493] motion-reduce:transition-none',
        className,
      )}
      style={{ ['--rpg-halo' as string]: r.halo }}
    >
      <RpgStyles />
      <span aria-hidden className="rpg-coin rpg-coin-hg" />
      <span aria-hidden className="rpg-coin rpg-coin-hd" />
      <span aria-hidden className="rpg-coin rpg-coin-bd" />
      <span aria-hidden className="rpg-coin rpg-coin-bg" />

      {/* Bandeau de rareté : emplacement, niveau, statistique principale, étoiles. */}
      <div className="rpg-halo relative overflow-hidden px-4 pb-3 pt-5" style={{ background: r.fond }}>
        <div className="relative z-[1] flex items-start justify-between gap-2">
          {emplacement && <span className="text-[11px] uppercase tracking-[0.08em] text-white/80">{emplacement}</span>}
          {niveau != null && <span className="rpg-niveau rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums">+{niveau}</span>}
        </div>
        <div className="relative z-[1] mt-2">
          <div className="text-[12px] text-white/80">{statPrincipale.libelle}</div>
          <div className="text-[27px] font-bold leading-none text-white tabular-nums">{statPrincipale.valeur}</div>
        </div>
        <div className="relative z-[1] mt-2.5 flex items-center gap-2">
          <RpgStars note={rarete} taille={13} />
          {element && <span className="ml-auto"><RpgElement element={element} taille={22} /></span>}
        </div>
      </div>

      {/* Sous-statistiques. */}
      {sousStats.length > 0 && (
        <div className="flex-1 px-4 py-2.5">
          {sousStats.map((s, i) => (
            <RpgStat key={i} libelle={s.libelle} valeur={s.valeur} />
          ))}
        </div>
      )}

      {/* Nom du set. */}
      <div className="border-t px-4 py-2.5" style={{ borderColor: 'rgba(211,188,142,.25)' }}>
        <span className="block truncate text-[13px] font-semibold" style={{ color: '#f0e6cf' }}>{nom}</span>
      </div>
    </Balise>
  );
}

/* -------------------------------------------------------------------------- */

const TALENTS: Record<'normale' | 'competence' | 'dechainement', string> = {
  normale: 'Attaque normale',
  competence: 'Compétence élémentaire',
  dechainement: 'Déchaînement élémentaire',
};

/**
 * Carte de compétence — le talent : un emblème élémentaire à gauche, le type et
 * le nom à droite, puis recharge, coût et description.
 *
 * L'emblème est décoratif (aria-hidden) ; l'élément est porté, lui, par la
 * pastille `RpgElement` qui a un nom accessible et une forme propre — la couleur
 * seule ne distingue pas sept teintes voisines.
 */
export function RpgSkillCard({
  nom,
  type = 'competence',
  element = 'foudre',
  niveau,
  recharge,
  cout,
  description,
  children,
  onClick,
  className,
}: {
  nom: string;
  type?: 'normale' | 'competence' | 'dechainement';
  element?: Element;
  niveau?: number;
  recharge?: string;
  cout?: string;
  description?: ReactNode;
  children?: ReactNode;
  onClick?: () => void;
  className?: string;
}) {
  const e = ELEMENTS[element];
  const Balise = onClick ? 'button' : 'div';
  return (
    <Balise
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={cn(
        'rpg rpg-nuit relative flex w-full items-start gap-4 rounded-lg p-4 text-left',
        onClick && 'transition-transform hover:-translate-y-0.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f0d493] motion-reduce:transition-none',
        className,
      )}
    >
      <RpgStyles />
      <span aria-hidden className="rpg-coin rpg-coin-hg" />
      <span aria-hidden className="rpg-coin rpg-coin-hd" />
      <span aria-hidden className="rpg-coin rpg-coin-bd" />
      <span aria-hidden className="rpg-coin rpg-coin-bg" />

      <div className="rpg-embleme h-16 w-16 shrink-0" style={{ ['--rpg-emb' as string]: e.teinte }} aria-hidden>
        <span style={{ color: '#fff', fontSize: 22 }}>{e.glyphe}</span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5 text-[11px] uppercase tracking-[0.06em]" style={{ color: OR }}>
            <RpgElement element={element} taille={16} />
            {TALENTS[type]}
          </span>
          {niveau != null && <span className="rpg-niveau rounded px-1.5 py-0.5 text-[11px] font-semibold tabular-nums">Nv. {niveau}</span>}
        </div>
        <h4 className="mt-1 text-[15px] font-semibold" style={{ color: '#f0e6cf' }}>{nom}</h4>
        {(recharge || cout) && (
          <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[12px] opacity-80">
            {recharge && <span>Recharge&nbsp;: <b className="font-semibold tabular-nums">{recharge}</b></span>}
            {cout && <span>Coût&nbsp;: <b className="font-semibold tabular-nums">{cout}</b></span>}
          </div>
        )}
        {(description ?? children) && (
          <p className="mt-2 text-[12.5px] leading-relaxed opacity-85">{description ?? children}</p>
        )}
      </div>
    </Balise>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Menu façon écran de pause — une colonne d'entrées à cadre d'or, la sélection
 * en relief. L'état actif ne tient pas à la seule couleur : l'entrée se décale,
 * prend un liseré, et porte `aria-current` pour les lecteurs d'écran. Chaque
 * entrée est un vrai bouton, focalisable au clavier.
 */
export function RpgMenu({
  items,
  valeur,
  onChange,
  titre,
  className,
}: {
  items: { id: string; libelle: string; glyphe?: ReactNode; badge?: ReactNode }[];
  valeur?: string;
  onChange?: (id: string) => void;
  titre?: ReactNode;
  className?: string;
}) {
  return (
    <nav aria-label="Menu" className={cn('rpg rpg-nuit relative rounded-lg p-3', className)}>
      <RpgStyles />
      <span aria-hidden className="rpg-coin rpg-coin-hg" />
      <span aria-hidden className="rpg-coin rpg-coin-hd" />
      <span aria-hidden className="rpg-coin rpg-coin-bd" />
      <span aria-hidden className="rpg-coin rpg-coin-bg" />

      {titre && (
        <>
          <div className="px-1 pb-1 text-[13px] font-semibold tracking-[0.06em]" style={{ color: '#f0e6cf' }}>{titre}</div>
          <RpgDivider className="mb-2" />
        </>
      )}

      <div className="rpg-menu">
        {items.map((it) => {
          const actif = it.id === valeur;
          return (
            <button
              key={it.id}
              type="button"
              onClick={() => onChange?.(it.id)}
              {...(actif ? { 'aria-current': true } : {})}
              className="rpg-menu-item"
            >
              <span className="rpg-menu-glyphe" aria-hidden><span>{it.glyphe ?? '◈'}</span></span>
              <span className="truncate text-[14px]">{it.libelle}</span>
              {it.badge != null && <span className="rpg-menu-badge">{it.badge}</span>}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
