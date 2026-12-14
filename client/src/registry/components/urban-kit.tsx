/*
 * @id     cmscore.registry_components_urban_kit
 * @do     definir_types_teinte_urbaine
 * @role   donnee
 * @layer  ui
 * @human  client — module « urban-kit ».
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Kit urbain — affichage de rue, bandes de danger, autocollants.
 *
 * ---------------------------------------------------------------------------
 * La recette qui porte tout : le panneau coupé en biais
 * ---------------------------------------------------------------------------
 * `clip-path` découpe l'élément **bordure comprise**. Un panneau à coins coupés
 * et à trait épais ne peut donc pas se faire avec une seule boîte : la bordure
 * disparaît sur les biseaux, et il ne reste qu'une forme sans contour.
 *
 * On empile deux couches découpées de la même façon : la première EST le trait,
 * la seconde est rentrée de son épaisseur et porte le fond. Le contour suit
 * alors la coupe sur tout son pourtour, angles compris.
 *
 * ---------------------------------------------------------------------------
 * Les trois autres
 * ---------------------------------------------------------------------------
 *   • **la bande de danger** — un `repeating-linear-gradient` à 45°. Deux
 *     arrêts, rien d'autre ; c'est la largeur des bandes qui fait la lecture,
 *     pas le nombre de couleurs ;
 *   • **le bouton en parallélogramme** — `skewX` sur la boîte, et `skewX`
 *     inverse sur le libellé. Sans cette contre-inclinaison le texte penche
 *     avec la boîte et devient pénible à lire ;
 *   • **le grand chiffre** — un `-webkit-text-stroke` épais sous un remplissage
 *     clair, doublé d'un exemplaire décalé. Deux couches, aucune image.
 *
 * ---------------------------------------------------------------------------
 * Ce que le style coûte, et ce qu'on en fait
 * ---------------------------------------------------------------------------
 * Il vit de capitales, d'italique et de lettres très espacées. Appliqué à un
 * paragraphe, c'est illisible : les capitales suppriment la silhouette des
 * mots, sur laquelle repose la lecture rapide. Les composants de ce kit
 * réservent donc ce traitement aux **étiquettes courtes** — titres, badges,
 * boutons — et laissent le texte courant en bas de casse.
 */

export type TeinteUrbaine = 'citron' | 'magenta' | 'cyan' | 'orange' | 'beton' | 'encre';

const TEINTES: Record<TeinteUrbaine, { face: string; encre: string }> = {
  citron: { face: '#f5e14c', encre: '#111114' },
  magenta: { face: '#ff3d7f', encre: '#ffffff' },
  cyan: { face: '#35e0ff', encre: '#0d1116' },
  orange: { face: '#ff6b1f', encre: '#14100c' },
  beton: { face: '#d8d5cc', encre: '#16161a' },
  encre: { face: '#16161a', encre: '#f2f0e8' },
};

const NOIR = '#111114';

/** La découpe : deux coins opposés rabattus. */
const coupe = (biais: number) =>
  `polygon(0 0, calc(100% - ${biais}px) 0, 100% ${biais}px, 100% 100%, ${biais}px 100%, 0 calc(100% - ${biais}px))`;

export function UrbanStyles() {
  useStyles('operateur-urbain', `
.urb {
  --urb-noir: ${NOIR};
  font-family: var(--urb-police, "Archivo", "Helvetica Neue", Arial, system-ui, sans-serif);
}
/* Reserve aux etiquettes courtes : sur un paragraphe, les capitales tres
   espacees suppriment la silhouette des mots et cassent la lecture. */
.urb-titraille {
  text-transform: uppercase;
  letter-spacing: .06em;
  font-weight: 800;
  font-style: italic;
}
.urb-bande {
  background: repeating-linear-gradient(45deg,
    var(--urb-noir) 0 14px,
    var(--urb-bande, #f5e14c) 14px 28px);
}
.urb-bouton {
  transition: translate .12s ease, filter .12s ease;
}
.urb-bouton:hover:not(:disabled) { filter: brightness(1.08); }
.urb-bouton:active:not(:disabled) { translate: 0 2px; }
.urb-bouton:focus-visible { outline: 3px solid #35e0ff; outline-offset: 3px; }

/* Le grain : trois voiles de points decales. Un stipple, pas du bruit — mais
   calcule, donc sans image a charger. */
.urb-grain {
  background-image:
    radial-gradient(circle at 15% 25%, rgba(0,0,0,.055) 0 1px, transparent 1px),
    radial-gradient(circle at 65% 55%, rgba(0,0,0,.045) 0 1px, transparent 1px),
    radial-gradient(circle at 40% 85%, rgba(255,255,255,.05) 0 1px, transparent 1px);
  background-size: 11px 11px, 17px 17px, 23px 23px;
}
.urb-chevrons {
  background: repeating-linear-gradient(115deg,
    var(--urb-chev, rgba(245,225,76,.9)) 0 6px,
    transparent 6px 18px);
}
@media (prefers-reduced-motion: reduce) { .urb-bouton { transition: none; } }
`);
  return null;
}

/* -------------------------------------------------------------------------- */

/**
 * Panneau à coins coupés, avec contour.
 *
 * Deux couches découpées : l'extérieure fait le trait, l'intérieure porte le
 * fond. Voir la note en tête de fichier — une seule boîte perdrait sa bordure
 * sur les biseaux.
 */
export function UrbanPanel({
  children,
  titre,
  teinte = 'encre',
  biais = 22,
  trait = 3,
  contour = NOIR,
  className,
}: {
  children?: ReactNode;
  titre?: ReactNode;
  teinte?: TeinteUrbaine;
  /** Longueur du coin rabattu, en px. */
  biais?: number;
  /** Épaisseur du contour, en px. */
  trait?: number;
  /**
   * Couleur du contour. Noire par defaut, ce qui suppose une page claire.
   *
   * Sur un fond sombre — le mur de beton de ce meme kit, par exemple — un trait
   * noir est invisible, et la coupe qu'il est cense souligner disparait avec
   * lui. Le composant ne peut pas savoir ce qu'il y a derriere : a forcer.
   */
  contour?: string;
  className?: string;
}) {
  const t = TEINTES[teinte];
  return (
    <div className={cn('urb relative', className)} style={{ background: contour, clipPath: coupe(biais) }}>
      <UrbanStyles />
      <div
        className="urb-grain relative"
        style={{
          margin: trait,
          background: t.face,
          color: t.encre,
          clipPath: coupe(Math.max(0, biais - trait)),
        }}
      >
        <div className="p-5">
          {titre && (
            <h3 className="urb-titraille mb-3 text-[15px]">{titre}</h3>
          )}
          <div className="text-[13.5px] leading-relaxed">{children}</div>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Bouton en parallélogramme.
 *
 * La boîte penche, le libellé se redresse. C'est la contre-inclinaison qui rend
 * le texte lisible : sans elle il suit la boîte, et un libellé penché de huit
 * degrés se lit nettement moins vite.
 */
export function UrbanButton({
  children,
  teinte = 'citron',
  taille = 'moyen',
  fleche = true,
  className,
  ...props
}: {
  children: ReactNode;
  teinte?: TeinteUrbaine;
  taille?: 'petit' | 'moyen' | 'grand';
  fleche?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const t = TEINTES[teinte];
  const tailles = {
    petit: 'px-4 py-1.5 text-[12px]',
    moyen: 'px-6 py-2.5 text-[14px]',
    grand: 'px-9 py-3.5 text-[16px]',
  } as const;

  return (
    <>
      <UrbanStyles />
      <button
        type="button"
        {...props}
        className={cn(
          'urb urb-bouton urb-titraille outline-none disabled:cursor-not-allowed disabled:opacity-45',
          tailles[taille],
          className,
        )}
        style={{
          background: t.face,
          color: t.encre,
          border: `3px solid ${NOIR}`,
          rotate: '0deg',
          transform: 'skewX(-9deg)',
          boxShadow: `5px 5px 0 ${NOIR}`,
        }}
      >
        <span className="inline-flex items-center gap-2" style={{ transform: 'skewX(9deg)' }}>
          {children}
          {fleche && <span aria-hidden>❯❯</span>}
        </span>
      </button>
    </>
  );
}

/* -------------------------------------------------------------------------- */

/** Bande de danger — en-tête de section, séparateur, cordon. */
export function UrbanTape({
  children,
  teinte = 'citron',
  angle = 0,
  className,
}: {
  children?: ReactNode;
  teinte?: TeinteUrbaine;
  /** Inclinaison de la bande entière, en degrés. */
  angle?: number;
  className?: string;
}) {
  const t = TEINTES[teinte];
  return (
    <div
      className={cn('urb urb-bande overflow-hidden', className)}
      style={{ ['--urb-bande' as string]: t.face, rotate: `${angle}deg` }}
    >
      <UrbanStyles />
      {children && (
        <div className="urb-titraille px-4 py-1.5 text-center text-[12px]" style={{ background: NOIR, color: t.face, margin: '4px 0' }}>
          {children}
        </div>
      )}
      {!children && <div className="h-6" />}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** Autocollant — étiquette collée de travers, avec son ombre décollée. */
export function UrbanSticker({
  children,
  teinte = 'magenta',
  angle = -6,
  className,
}: {
  children: ReactNode;
  teinte?: TeinteUrbaine;
  angle?: number;
  className?: string;
}) {
  const t = TEINTES[teinte];
  return (
    <span
      className={cn('urb urb-titraille inline-block px-3 py-1 text-[12px]', className)}
      style={{
        background: t.face,
        color: t.encre,
        border: '3px solid #ffffff',
        rotate: `${angle}deg`,
        filter: 'drop-shadow(2px 3px 0 rgba(0,0,0,.45))',
      }}
    >
      <UrbanStyles />
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */

/** Grand chiffre — contour épais, remplissage clair, double décalé. */
export function UrbanNumber({
  valeur,
  legende,
  teinte = 'citron',
  taille = 96,
  className,
}: {
  valeur: ReactNode;
  legende?: string;
  teinte?: TeinteUrbaine;
  taille?: number;
  className?: string;
}) {
  const t = TEINTES[teinte];
  return (
    <div className={cn('urb', className)}>
      <UrbanStyles />
      <span className="relative inline-block">
        {/* L'exemplaire du dessous, decale : c'est lui qui donne l'epaisseur. */}
        <span
          aria-hidden
          className="urb-titraille absolute left-[3px] top-[3px] tabular-nums"
          style={{ fontSize: taille, lineHeight: 0.86, color: NOIR }}
        >
          {valeur}
        </span>
        <span
          className="urb-titraille relative tabular-nums"
          style={{
            fontSize: taille,
            lineHeight: 0.86,
            color: t.face,
            WebkitTextStroke: `3px ${NOIR}`,
            paintOrder: 'stroke fill',
          }}
        >
          {valeur}
        </span>
      </span>
      {legende && <p className="urb-titraille mt-2 text-[11px] opacity-70">{legende}</p>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** Bande de chevrons — direction, progression, décor de bord. */
export function UrbanChevrons({
  teinte = 'citron',
  hauteur = 10,
  className,
}: {
  teinte?: TeinteUrbaine;
  hauteur?: number;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn('urb urb-chevrons block', className)}
      style={{ ['--urb-chev' as string]: TEINTES[teinte].face, height: hauteur }}
    >
      <UrbanStyles />
    </span>
  );
}

/* -------------------------------------------------------------------------- */

/** Le mur de béton : un aplat sourd, du grain, et rien d'autre. */
export function UrbanStage({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div className={cn('urb urb-grain relative', className)} style={{ background: '#1a1a1f' }}>
      <UrbanStyles />
      {children}
    </div>
  );
}
