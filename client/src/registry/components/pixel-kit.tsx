/*
 * @id     cmscore.registry_components_pixel_kit
 * @do     definir_types_teinte_pixel
 * @role   donnee
 * @layer  ui
 * @human  client — module « pixel-kit ».
 */
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Kit pixel — l'interface des consoles 8 bits, dessinée sans une seule image.
 *
 * ---------------------------------------------------------------------------
 * La recette : un cadre à coins crantés, en ombres portées
 * ---------------------------------------------------------------------------
 * Une `border` a forcément des coins pleins ; un `border-radius` les arrondit.
 * Ni l'un ni l'autre ne donne le contour **cranté** d'un cadre 8 bits, où le
 * pixel d'angle manque.
 *
 * La solution : quatre `box-shadow` sans flou ni étalement, décalés d'un pixel
 * vers le haut, le bas, la gauche et la droite. Leur réunion forme une croix —
 * donc un cadre dont les quatre angles sont creusés d'exactement un pixel. Une
 * seconde couronne à deux pixels épaissit le trait sans remplir les angles.
 *
 * Tout dérive de `--u`, la taille du pixel. La changer met le cadre, l'ombre et
 * l'enfoncement à l'échelle d'un coup, sans qu'aucun des trois ne dérive.
 *
 * ---------------------------------------------------------------------------
 * Ce que ce kit ne fait pas : charger une police
 * ---------------------------------------------------------------------------
 * Une police pixel est un fichier binaire sous licence, et ce registre ne sert
 * que du code. En embarquer une engagerait celui qui installe sur des droits
 * qu'il n'a pas demandés. La forme vient donc du cadre, pas des lettres : le
 * kit s'en tient à une pile monospace système. Posez la vôtre sur
 * `--px-police` si vous en avez une.
 */

export type TeintePixel = 'ardoise' | 'sang' | 'foret' | 'or' | 'ciel' | 'os';

const NOIR = '#12121a';
const OS = '#efece1';

/**
 * Chaque teinte porte la couleur de son cadre.
 *
 * Un cadre toujours noir disparaît sur un fond sombre — c'est exactement ce qui
 * arrive au style sur un ciel de nuit. Les faces claires prennent donc un cadre
 * d'encre, les faces sombres un cadre d'os. C'est la convention des consoles
 * de l'époque, et c'est aussi la seule qui tienne le contraste des deux côtés.
 */
const TEINTES: Record<TeintePixel, { face: string; encre: string; clair: string; bord: string }> = {
  ardoise: { face: '#4a5568', encre: '#ffffff', clair: '#718096', bord: OS },
  sang: { face: '#c53030', encre: '#ffffff', clair: '#f56565', bord: OS },
  foret: { face: '#2f855a', encre: '#ffffff', clair: '#48bb78', bord: OS },
  or: { face: '#d69e2e', encre: '#1a202c', clair: '#f6e05e', bord: NOIR },
  ciel: { face: '#2b6cb0', encre: '#ffffff', clair: '#4299e1', bord: OS },
  os: { face: '#e2e0d5', encre: '#1a202c', clair: '#ffffff', bord: NOIR },
};

export function PixelStyles() {
  useStyles('operateur-pixel', `
.px {
  --u: 4px;
  --px-bord: ${NOIR};
  font-family: var(--px-police, ui-monospace, "Cascadia Mono", "DejaVu Sans Mono", monospace);
  image-rendering: pixelated;
  border-radius: 0;
}
/* Quatre rectangles decales : leur reunion est une croix, donc un cadre dont
   les angles manquent d'un pixel. Deux couronnes pour epaissir le trait. */
.px-cadre {
  box-shadow:
    0 calc(var(--u) * -1) 0 0 var(--px-bord),
    0 var(--u) 0 0 var(--px-bord),
    calc(var(--u) * -1) 0 0 0 var(--px-bord),
    var(--u) 0 0 0 var(--px-bord),
    0 calc(var(--u) * -2) 0 0 var(--px-bord),
    0 calc(var(--u) * 2) 0 0 var(--px-bord),
    calc(var(--u) * -2) 0 0 0 var(--px-bord),
    calc(var(--u) * 2) 0 0 0 var(--px-bord);
}
/* Le lisere clair du haut : la lumiere de l'ecran, en une seule marche. */
.px-relief { position: relative; }
.px-relief::before {
  content: ""; position: absolute; inset: 0 0 auto 0; height: var(--u);
  background: var(--px-clair); pointer-events: none;
}
.px-clic { transition: none; }
.px-clic:active:not(:disabled) { translate: 0 var(--u); }
.px-clic:active:not(:disabled)::before { opacity: 0; }
.px-clic:focus-visible { outline: var(--u) solid #ffe066; outline-offset: calc(var(--u) * 2); }

.px-champ { box-shadow: inset 0 0 0 var(--u) ${NOIR}; }

.px-etoile { animation: px-scintille 1.2s steps(2, jump-none) infinite; }
@keyframes px-scintille { 50% { opacity: .25; } }
@media (prefers-reduced-motion: reduce) { .px-etoile { animation: none; } }
`);
  return null;
}

/* -------------------------------------------------------------------------- */

export function PixelPanel({
  children,
  titre,
  teinte = 'ardoise',
  unite = 4,
  bord,
  className,
}: {
  children?: ReactNode;
  titre?: ReactNode;
  teinte?: TeintePixel;
  /** Taille du pixel, en px. Tout le kit s'y accroche. */
  unite?: number;
  /**
   * Couleur du cadre. Par defaut, celle qui contraste avec la FACE.
   *
   * A forcer quand c'est le FOND qui compte : une face claire sur un ciel de
   * nuit garde un cadre d'encre, donc invisible. Le composant ne peut pas
   * deviner ce qu'il y a derriere lui.
   */
  bord?: string;
  className?: string;
}) {
  const t = TEINTES[teinte];
  return (
    <div
      className={cn('px px-cadre px-relief p-4', className)}
      style={{
        ['--u' as string]: `${unite}px`,
        ['--px-clair' as string]: t.clair,
        ['--px-bord' as string]: bord ?? t.bord,
        background: t.face,
        color: t.encre,
        marginInline: unite * 2,
        marginBlock: unite * 2,
      }}
    >
      <PixelStyles />
      {titre && (
        <h3 className="mb-3 text-[13px] font-bold uppercase tracking-[0.18em]" style={{ textShadow: `2px 2px 0 ${NOIR}` }}>
          {titre}
        </h3>
      )}
      <div className="text-[13px] leading-relaxed">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export function PixelButton({
  children,
  teinte = 'or',
  unite = 4,
  bord,
  pleineLargeur,
  className,
  ...props
}: {
  children: ReactNode;
  teinte?: TeintePixel;
  unite?: number;
  /** Voir `PixelPanel` : a forcer quand le fond prime sur la face. */
  bord?: string;
  pleineLargeur?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const t = TEINTES[teinte];
  return (
    <>
      <PixelStyles />
      <button
        type="button"
        {...props}
        className={cn(
          'px px-cadre px-relief px-clic px-3 py-2 text-[12px] font-bold uppercase tracking-[0.14em] outline-none',
          'disabled:cursor-not-allowed disabled:opacity-50',
          pleineLargeur && 'w-full',
          className,
        )}
        style={{
          ['--u' as string]: `${unite}px`,
          ['--px-clair' as string]: t.clair,
          ['--px-bord' as string]: bord ?? t.bord,
          background: t.face,
          color: t.encre,
          marginInline: unite * 2,
          marginBlock: unite * 2,
        }}
      >
        {children}
      </button>
    </>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Jauge en blocs.
 *
 * Le remplissage est arrondi au bloc entier et le libellé porte la valeur
 * exacte : un demi-bloc peint serait une précision que le style ne peut pas
 * rendre, et que personne ne saurait lire.
 */
export function PixelBar({
  valeur,
  max = 100,
  libelle,
  blocs = 10,
  teinte = 'sang',
  unite = 4,
  className,
}: {
  valeur: number;
  max?: number;
  libelle: string;
  blocs?: number;
  teinte?: TeintePixel;
  unite?: number;
  className?: string;
}) {
  const ratio = Math.min(1, Math.max(0, valeur / max));
  const pleins = Math.round(ratio * blocs);
  const t = TEINTES[teinte];

  return (
    <div className={cn('px', className)} style={{ ['--u' as string]: `${unite}px` }}>
      <PixelStyles />
      <div className="mb-1 flex items-baseline justify-between text-[11px] font-bold uppercase tracking-[0.16em]">
        <span>{libelle}</span>
        <span className="tabular-nums">{Math.round(valeur)}/{max}</span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={Math.round(valeur)}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={libelle}
        className="flex gap-[2px] p-[2px]"
        style={{ background: NOIR }}
      >
        {Array.from({ length: blocs }, (_, i) => (
          <span
            key={i}
            className="h-3 flex-1"
            style={{ background: i < pleins ? t.face : '#2d2d3a' }}
          />
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export function PixelField({
  label,
  unite = 4,
  className,
  id,
  ...props
}: { label: string; unite?: number } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={cn('px grid gap-1.5', className)} style={{ ['--u' as string]: `${unite}px` }}>
      <PixelStyles />
      <label htmlFor={id} className="text-[11px] font-bold uppercase tracking-[0.16em]">{label}</label>
      <input
        id={id}
        {...props}
        className="px px-champ px-clic px-3 py-2 text-[13px] outline-none"
        style={{ ['--u' as string]: `${unite}px`, ['--px-bord' as string]: NOIR, background: TEINTES.os.face, color: NOIR }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** Le ciel étoilé qui va derrière — des points posés à la main, pas une image. */
export function PixelStage({
  children,
  className,
  etoiles = 26,
}: {
  children?: ReactNode;
  className?: string;
  etoiles?: number;
}) {
  // Positions déterministes : un pseudo-aléatoire à graine fixe, sinon les
  // étoiles sautent d'une place à l'autre à chaque rendu.
  const points = Array.from({ length: etoiles }, (_, i) => {
    // Deux multiplications premieres entre elles plutot qu'un decalage de bits :
    // `>>` travaille sur un entier SIGNE de 32 bits, et une graine au-dela de
    // 2^31 repassait en negatif — les etoiles atterrissaient hors du cadre.
    const x = (i * 73 + 17) % 100;
    const y = (i * 137 + 41) % 100;
    return { x, y, gros: i % 7 === 0, retard: (i % 5) * 0.24 };
  });

  return (
    <div className={cn('relative overflow-hidden', className)} style={{ background: '#0d0d18' }}>
      <PixelStyles />
      {points.map((p, i) => (
        <span
          key={i}
          aria-hidden
          className="px-etoile absolute"
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: p.gros ? 6 : 3,
            height: p.gros ? 6 : 3,
            background: p.gros ? '#ffe066' : '#ffffff',
            opacity: p.gros ? 0.9 : 0.55,
            animationDelay: `${p.retard}s`,
          }}
        />
      ))}
      <div className="relative">{children}</div>
    </div>
  );
}
