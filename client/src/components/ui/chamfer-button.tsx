import type { AnchorHTMLAttributes, ButtonHTMLAttributes, CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Bouton à pans coupés — l'hexagone allongé des écrans de jeu de rôle.
 *
 * ---------------------------------------------------------------------------
 * La recette
 * ---------------------------------------------------------------------------
 * Deux pseudo-éléments découpés par le même `clip-path` à six points : le
 * premier, plein cadre, peint le liseré ; le second, rentré de 2 px, peint le
 * remplissage. Le liseré n'est donc pas une bordure — une bordure suivrait le
 * rectangle, pas les pans — mais ce qui dépasse du remplissage.
 *
 * Le polygone est écrit DANS les pseudo-éléments et lit `--chamfer-pan` par
 * héritage. Le calculer sur le bouton et le transmettre tout fait casserait
 * dès qu'une taille redéfinit le pan : la valeur serait figée à l'ancienne.
 *
 * L'ombre passe par `filter: drop-shadow` et non `box-shadow` : celle-ci
 * dessinerait un rectangle sous la forme découpée.
 *
 * ---------------------------------------------------------------------------
 * Couleurs
 * ---------------------------------------------------------------------------
 * Deux tons prêts (or, marine). Pour un autre, passez trois variables par
 * `style` : `--chamfer-bord`, `--chamfer-fond`, `--chamfer-encre`. Chacune
 * accepte un dégradé.
 *
 * Le focus clavier est un contour rectangulaire décalé, pas un liseré de la
 * forme : il reste visible quelle que soit la teinte du bouton.
 */

export type TonChamfer = 'or' | 'marine';
export type TailleChamfer = 'petit' | 'moyen' | 'grand';

const TONS: Record<TonChamfer, Record<string, string>> = {
  or: {
    '--chamfer-bord': 'linear-gradient(180deg,#fff3c8,#8a5f17)',
    '--chamfer-fond': 'linear-gradient(180deg,#fde9a8 0%,#f2cb62 46%,#dfaa45 54%,#edc35c 100%)',
    '--chamfer-encre': '#2a1b05',
  },
  marine: {
    '--chamfer-bord': 'linear-gradient(180deg,#fbe39a,#b8862b)',
    '--chamfer-fond': 'linear-gradient(180deg,rgba(24,52,112,.97),rgba(8,22,58,.97))',
    '--chamfer-encre': '#fffaf0',
  },
};

const CSS = `
.chamfer {
  --chamfer-pan: 12px; --chamfer-h: 44px;
  position: relative; display: inline-flex; flex: none; padding: 0; border: 0; background: none;
  font: inherit; color: var(--chamfer-encre, #2a1b05); text-decoration: none; cursor: pointer;
  filter: drop-shadow(0 6px 12px rgba(3,12,36,.35));
  transition: transform .2s cubic-bezier(.16,1,.3,1), filter .2s ease;
  -webkit-tap-highlight-color: transparent;
}
.chamfer:hover:not(:disabled):not([aria-disabled="true"]) {
  transform: translateY(-1px);
  filter: drop-shadow(0 10px 16px rgba(3,12,36,.45)) brightness(1.05);
}
.chamfer:active:not(:disabled):not([aria-disabled="true"]) { transform: translateY(0); filter: drop-shadow(0 3px 6px rgba(3,12,36,.35)); }
.chamfer:disabled, .chamfer[aria-disabled="true"] { opacity: .5; cursor: not-allowed; }
.chamfer:focus-visible { outline: 2px solid var(--chamfer-focus, #fbe39a); outline-offset: 4px; border-radius: 4px; }
.chamfer-in {
  position: relative; isolation: isolate; width: 100%;
  display: inline-flex; align-items: center; justify-content: center; gap: .55em;
  height: var(--chamfer-h); padding: 0 calc(var(--chamfer-pan) + 1.1em);
  font-weight: 700; line-height: 1; letter-spacing: .01em; white-space: nowrap;
}
.chamfer-in::before, .chamfer-in::after {
  content: ""; position: absolute;
  clip-path: polygon(var(--chamfer-pan) 0, calc(100% - var(--chamfer-pan)) 0, 100% 50%, calc(100% - var(--chamfer-pan)) 100%, var(--chamfer-pan) 100%, 0 50%);
}
.chamfer-in::before { inset: 0; z-index: -2; background: var(--chamfer-bord, #b8862b); }
.chamfer-in::after { inset: 2px; z-index: -1; background: var(--chamfer-fond, #f2cb62); }
.chamfer-in > svg { flex: none; }
.chamfer.chamfer-petit { --chamfer-pan: 10px; --chamfer-h: 36px; font-size: .86rem; }
.chamfer.chamfer-moyen { font-size: .98rem; }
.chamfer.chamfer-grand { --chamfer-pan: 16px; --chamfer-h: 56px; font-size: 1.1rem; }
.chamfer.chamfer-large { width: 100%; }
@media (prefers-reduced-motion: reduce) { .chamfer { transition: none; } }
`;

function useChamfer() {
  useStyles('operateur-chamfer', CSS);
}

interface Commun {
  children: ReactNode;
  ton?: TonChamfer;
  taille?: TailleChamfer;
  /** Occupe toute la largeur de son parent. */
  pleineLargeur?: boolean;
  /** Icône posée avant le libellé. */
  icone?: ReactNode;
}

function habillage(ton: TonChamfer, taille: TailleChamfer, pleineLargeur: boolean | undefined, className?: string, style?: CSSProperties) {
  return {
    className: cn('chamfer', `chamfer-${taille}`, `chamfer-ton-${ton}`, pleineLargeur && 'chamfer-large', className),
    // Le style passé en dernier gagne : c'est par là qu'on fournit un ton sur mesure.
    style: { ...TONS[ton], ...style } as CSSProperties,
  };
}

/*
 * @id     ui.chamferButton
 * @do     afficher_bouton_pans_coupes
 * @role   ui
 * @layer  ui
 * @human  Bouton à pans coupés (or ou marine) des écrans de jeu de rôle, avec liseré dessiné par découpe.
 */
export function ChamferButton({
  children,
  ton = 'or',
  taille = 'moyen',
  pleineLargeur,
  icone,
  className,
  style,
  type = 'button',
  ...props
}: Commun & ButtonHTMLAttributes<HTMLButtonElement>) {
  useChamfer();
  return (
    <button type={type} {...props} {...habillage(ton, taille, pleineLargeur, className, style)}>
      <span className="chamfer-in">{icone}{children}</span>
    </button>
  );
}

/** Même bouton, rendu en lien — pour un appel à l'action qui change de page. */
/*
 * @id     ui.chamferButton.ChamferLink
 * @do     afficher_lien_pans_coupes
 * @role   ui
 * @layer  ui
 * @human  Variante lien du bouton à pans coupés.
 */
export function ChamferLink({
  children,
  ton = 'or',
  taille = 'moyen',
  pleineLargeur,
  icone,
  className,
  style,
  ...props
}: Commun & AnchorHTMLAttributes<HTMLAnchorElement>) {
  useChamfer();
  return (
    <a {...props} {...habillage(ton, taille, pleineLargeur, className, style)}>
      <span className="chamfer-in">{icone}{children}</span>
    </a>
  );
}
