/*
 * @id     cmscore.registry_components_swiss_kit
 * @do     swiss_styles
 * @role   donnee
 * @layer  ui
 * @human  client — module « swiss-kit ».
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Kit suisse — grille stricte, échelle typographique, rouge signal.
 *
 * ---------------------------------------------------------------------------
 * Ce que le style est réellement
 * ---------------------------------------------------------------------------
 * Ce n'est pas une palette, c'est une contrainte : **tout s'aligne sur la même
 * grille**, y compris ce qui n'en a pas besoin. Ce qui produit la rigueur n'est
 * pas ce qu'on ajoute, c'est ce qu'on retire — aucun arrondi, aucune ombre,
 * aucun dégradé, une seule couleur d'accent.
 *
 * ---------------------------------------------------------------------------
 * Deux détails qui font la différence
 * ---------------------------------------------------------------------------
 * **La grille est vraie.** `SwissGrid` pose douze colonnes CSS et sait afficher
 * ses propres lignes de construction. Les enfants s'y accrochent par leur span,
 * ils ne sont pas placés à l'œil — c'est ce qui fait qu'un bloc ajouté six mois
 * plus tard reste aligné.
 *
 * **La ligne de base compte.** Les grands nombres portent `tabular-nums` : sans
 * cela, un chiffre qui change fait bouger toute la colonne, et l'alignement qui
 * justifiait la grille disparaît au premier rafraîchissement.
 *
 * ---------------------------------------------------------------------------
 * Sur les polices
 * ---------------------------------------------------------------------------
 * Le style est associé à des familles précises — toutes sous licence, et un
 * registre qui ne sert que du code n'a pas à les embarquer. La pile utilisée
 * ici est la sans-serif système, qui en est proche partout. Posez la vôtre sur
 * `--sw-police`.
 */

export function SwissStyles() {
  useStyles('operateur-suisse', `
.sw {
  --sw-encre: #111111;
  --sw-papier: #f2f2f0;
  --sw-rouge: #e2231a;
  --sw-colonnes: 12;
  color: var(--sw-encre);
  font-family: var(--sw-police, "Helvetica Neue", Helvetica, Arial, system-ui, sans-serif);
  font-feature-settings: "tnum";
  border-radius: 0;
}
.sw-grille {
  display: grid;
  grid-template-columns: repeat(var(--sw-colonnes), minmax(0, 1fr));
}
/* Les lignes de construction : un degrade repete, une periode par colonne.
   Surtout PAS de background-size en plus — les longueurs du degrade se
   resolvent alors contre la tuile et non contre l'element, et douze guides
   deviennent cent quarante-quatre hachures. */
.sw-grille-visible { position: relative; }
.sw-grille-visible::before {
  content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 0;
  background: repeating-linear-gradient(90deg,
    rgba(17,17,17,.16) 0 1px,
    transparent 1px calc(100% / var(--sw-colonnes)));
}
.sw-grille-visible > * { position: relative; z-index: 1; }

.sw-titre { text-wrap: balance; letter-spacing: -0.028em; font-weight: 700; line-height: .95; }
.sw-nombre { font-variant-numeric: tabular-nums; letter-spacing: -0.05em; line-height: .82; font-weight: 700; }
.sw-filet { border: 0; border-top: 2px solid var(--sw-encre); }
.sw-etiquette { font-size: 11px; letter-spacing: .18em; text-transform: uppercase; font-weight: 700; }

/* Sous 640 px la grille de douze n'a plus de sens : une colonne de 30 px de
   large ne contient rien. Tout repasse en pleine largeur. */
@media (max-width: 640px) {
  .sw-grille > * { grid-column: 1 / -1 !important; }
  .sw-grille-visible::before { display: none; }
}
`);
  return null;
}

/* -------------------------------------------------------------------------- */

export function SwissGrid({
  children,
  colonnes = 12,
  lignes = false,
  className,
}: {
  children?: ReactNode;
  colonnes?: number;
  /** Affiche les lignes de construction. Utile pour vérifier un alignement. */
  lignes?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn('sw sw-grille gap-x-4 gap-y-6', lignes && 'sw-grille-visible', className)}
      style={{ ['--sw-colonnes' as string]: colonnes }}
    >
      <SwissStyles />
      {children}
    </div>
  );
}

/**
 * Une cellule : combien de colonnes, et à partir de laquelle.
 *
 * `debut` est **facultatif**, et c'est ce qui compte. Sans lui, la cellule
 * prend simplement sa largeur et se range à la suite de la précédente — trois
 * cellules de quatre colonnes tiennent donc sur une ligne. Le forcer à 1 par
 * défaut, comme c'est tentant, replace chaque cellule en tête de rangée et
 * empile tout verticalement, quelle que soit la largeur déclarée.
 *
 * On ne le renseigne donc que pour caler délibérément un bloc sur une colonne
 * précise — un titre à gauche, sa date au tiers droit.
 */
export function SwissCell({
  children,
  debut,
  etendue = 12,
  className,
}: {
  children?: ReactNode;
  debut?: number;
  etendue?: number;
  className?: string;
}) {
  return (
    <div
      className={cn('sw min-w-0', className)}
      style={{ gridColumn: debut ? `${debut} / span ${etendue}` : `span ${etendue} / span ${etendue}` }}
    >
      {children}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export function SwissHeading({
  children,
  niveau = 2,
  className,
}: {
  children: ReactNode;
  niveau?: 1 | 2 | 3;
  className?: string;
}) {
  const Balise = `h${niveau}` as 'h1' | 'h2' | 'h3';
  const tailles = {
    1: 'text-[clamp(2.4rem,8vw,5.5rem)]',
    2: 'text-[clamp(1.5rem,4vw,2.4rem)]',
    3: 'text-[1.1rem]',
  } as const;
  return (
    <>
      <SwissStyles />
      <Balise className={cn('sw sw-titre', tailles[niveau], className)}>{children}</Balise>
    </>
  );
}

/* -------------------------------------------------------------------------- */

/** Le grand chiffre — la figure centrale du style. */
export function SwissNumber({
  valeur,
  legende,
  accent = false,
  className,
}: {
  valeur: ReactNode;
  legende?: string;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('sw', className)}>
      <SwissStyles />
      <p
        className="sw-nombre text-[clamp(2.6rem,9vw,6rem)]"
        style={accent ? { color: 'var(--sw-rouge)' } : undefined}
      >
        {valeur}
      </p>
      {legende && <p className="sw-etiquette mt-3">{legende}</p>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export function SwissRule({ epais = false, accent = false, className }: { epais?: boolean; accent?: boolean; className?: string }) {
  return (
    <>
      <SwissStyles />
      <hr
        className={cn('sw sw-filet', className)}
        style={{ borderTopWidth: epais ? 6 : 2, borderTopColor: accent ? 'var(--sw-rouge)' : undefined }}
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */

export function SwissTag({
  children,
  accent = false,
  className,
}: {
  children: ReactNode;
  accent?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn('sw sw-etiquette inline-block px-2 py-1', className)}
      style={
        accent
          ? { background: 'var(--sw-rouge)', color: '#ffffff' }
          : { background: 'var(--sw-encre)', color: 'var(--sw-papier)' }
      }
    >
      <SwissStyles />
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */

/** La feuille : papier cassé, marges larges, rien d'autre. */
export function SwissSheet({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div className={cn('sw p-6 sm:p-10', className)} style={{ background: 'var(--sw-papier)' }}>
      <SwissStyles />
      {children}
    </div>
  );
}
