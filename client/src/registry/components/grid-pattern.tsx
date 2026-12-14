/*
 * @id     cmscore.registry_components_grid_pattern
 * @do     afficher_composant
 * @role   composant
 * @layer  ui
 * @human  Registre de composants : « grid-pattern ».
 */
import { cn } from '@/lib/cn';

/**
 * Fond quadrille, en SVG.
 *
 * Derive de Magic UI (MIT) — https://magicui.design
 *
 * Un `<pattern>` SVG plutot qu'un `background-image` en degrade repete : le
 * trait reste net a tous les zooms, et la maille se change par une seule
 * propriete. Le masque radial evite le tapis de milimetre uniforme, qui donne
 * toujours un aspect de brouillon.
 */
export function GridPattern({
  maille = 48,
  trait = 'rgba(255,255,255,.5)',
  opacite = 0.16,
  masque = 'radial-gradient(120% 90% at 30% 0%, #000 30%, transparent 75%)',
  className,
}: {
  maille?: number;
  trait?: string;
  opacite?: number;
  /** `mask-image` CSS. `undefined` pour couvrir toute la surface. */
  masque?: string;
  className?: string;
}) {
  const id = `grille-${maille}`;
  return (
    <svg
      aria-hidden
      className={cn('pointer-events-none absolute inset-0 size-full', className)}
      style={{ opacity: opacite, maskImage: masque, WebkitMaskImage: masque }}
    >
      <defs>
        <pattern id={id} width={maille} height={maille} patternUnits="userSpaceOnUse">
          <path d={`M ${maille} 0 L 0 0 0 ${maille}`} fill="none" stroke={trait} strokeWidth="1" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill={`url(#${id})`} />
    </svg>
  );
}
