/*
 * @id     cmscore.registry_components_scroll_progress
 * @do     afficher_composant
 * @role   composant
 * @layer  ui
 * @human  Registre de composants : « scroll-progress ».
 */
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

/**
 * Barre de progression de lecture, collee en haut de page.
 *
 * Le calcul se fait sur `scrollHeight - innerHeight` et non sur `scrollHeight`
 * seul : sans cela, la barre n'atteint jamais 100 % puisqu'il reste toujours
 * une hauteur d'ecran sous le curseur. C'est le detail qui fait qu'une barre
 * « ne marche pas » alors qu'elle bouge.
 */
export function ScrollProgress({
  className,
  couleur = 'linear-gradient(90deg,var(--st-accent, #8b5cf6),#06b6d4)',
  epaisseur = 2,
}: {
  className?: string;
  couleur?: string;
  epaisseur?: number;
}) {
  const [p, setP] = useState(0);

  useEffect(() => {
    const calcul = () => {
      const total = document.documentElement.scrollHeight - window.innerHeight;
      setP(total > 0 ? Math.min(1, window.scrollY / total) : 0);
    };
    calcul();
    window.addEventListener('scroll', calcul, { passive: true });
    window.addEventListener('resize', calcul);
    return () => {
      window.removeEventListener('scroll', calcul);
      window.removeEventListener('resize', calcul);
    };
  }, []);

  return (
    <div
      role="progressbar"
      aria-label="Progression de lecture"
      aria-valuenow={Math.round(p * 100)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn('fixed inset-x-0 top-0 z-[70] origin-left', className)}
      style={{ height: epaisseur, background: couleur, transform: `scaleX(${p})`, transition: 'transform .1s linear' }}
    />
  );
}
