/*
 * @id     cmscore.registry_components_aurora_background
 * @do     afficher_composant
 * @role   composant
 * @layer  ui
 * @human  Registre de composants : « aurora-background ».
 */
import { useEffect, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Fond aurore : deux voiles très étalés en dérive lente, plus une grille
 * masquée en radial.
 *
 * La couleur vient du FOND, jamais d'un dégradé posé sur le texte : un
 * `background-clip: text` sur un titre entier réduit toujours le contraste, et
 * un portfolio se lit avant de briller.
 */
export function AuroraBackground({
  children,
  className,
  couleurs = ['#7c3aed', '#06b6d4'],
  grille = true,
}: {
  children?: ReactNode;
  className?: string;
  /** Les deux teintes des voiles. */
  couleurs?: [string, string] | string[];
  grille?: boolean;
}) {
  const [anime, setAnime] = useState(true);

  // Le mouvement se coupe pour qui l'a demandé au système : une animation de
  // fond n'est pas un détail pour quelqu'un que le défilement rend malade.
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const suivre = () => setAnime(!mq.matches);
    suivre();
    mq.addEventListener('change', suivre);
    return () => mq.removeEventListener('change', suivre);
  }, []);

  return (
    <div className={cn('relative isolate overflow-hidden', className)}>
      <div aria-hidden className="pointer-events-none absolute inset-0 -z-10">
        <div
          className={cn(
            'absolute -left-1/4 -top-1/3 size-[42rem] rounded-full opacity-45 blur-[110px]',
            anime && 'animate-[aurore-derive_22s_ease-in-out_infinite]',
          )}
          style={{ background: `radial-gradient(circle, ${couleurs[0]}, transparent 62%)` }}
        />
        <div
          className={cn(
            'absolute -right-1/4 top-1/4 size-[38rem] rounded-full opacity-35 blur-[110px]',
            anime && 'animate-[aurore-derive_28s_ease-in-out_infinite_reverse]',
          )}
          style={{ background: `radial-gradient(circle, ${couleurs[1]}, transparent 62%)` }}
        />
        {grille && (
          <div
            className="absolute inset-0 opacity-[0.16]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,.5) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.5) 1px, transparent 1px)',
              backgroundSize: '56px 56px',
              maskImage: 'radial-gradient(120% 90% at 30% 0%, #000 30%, transparent 75%)',
            }}
          />
        )}
      </div>
      {children}
      <style>{`
        @keyframes aurore-derive {
          0%, 100% { transform: translate3d(0,0,0) scale(1); }
          50%      { transform: translate3d(3%, -4%, 0) scale(1.08); }
        }
      `}</style>
    </div>
  );
}
