/*
 * @id     cmscore.registry_components_marquee
 * @do     afficher_composant
 * @role   composant
 * @layer  ui
 * @human  Registre de composants : « marquee ».
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Bandeau défilant.
 *
 * Dérivé de Magic UI (MIT) — https://magicui.design
 *
 * Le contenu est dupliqué `repetitions` fois : c'est ce qui rend la boucle
 * invisible. Avec une seule copie, on voit le retour au début à chaque tour.
 * Le défilement s'arrête au survol, et entièrement sous prefers-reduced-motion :
 * un bandeau qui bouge en permanence est épuisant à lire.
 */
export function Marquee({
  children,
  className,
  vitesse = 32,
  inverse = false,
  vertical = false,
  pauseAuSurvol = true,
  repetitions = 4,
}: {
  children: ReactNode;
  className?: string;
  /** Durée d'un tour complet, en secondes. */
  vitesse?: number;
  inverse?: boolean;
  vertical?: boolean;
  pauseAuSurvol?: boolean;
  repetitions?: number;
}) {
  return (
    <div
      className={cn(
        'group flex overflow-hidden [gap:var(--espace)]',
        vertical ? 'flex-col' : 'flex-row',
        className,
      )}
      style={{ ['--espace' as string]: '1rem', ['--duree' as string]: `${vitesse}s` }}
    >
      {Array.from({ length: repetitions }, (_, i) => (
        <div
          key={i}
          aria-hidden={i > 0}
          className={cn(
            'flex shrink-0 justify-around [gap:var(--espace)]',
            vertical ? 'animate-[marquee-v_var(--duree)_linear_infinite] flex-col' : 'animate-[marquee-h_var(--duree)_linear_infinite] flex-row',
            inverse && '[animation-direction:reverse]',
            pauseAuSurvol && 'group-hover:[animation-play-state:paused]',
            'motion-reduce:animate-none',
          )}
        >
          {children}
        </div>
      ))}
      <style>{`
        @keyframes marquee-h { from { transform: translateX(0) } to { transform: translateX(calc(-100% - var(--espace))) } }
        @keyframes marquee-v { from { transform: translateY(0) } to { transform: translateY(calc(-100% - var(--espace))) } }
      `}</style>
    </div>
  );
}
