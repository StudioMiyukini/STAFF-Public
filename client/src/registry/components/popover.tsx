/*
 * @id     cmscore.registry_components_popover
 * @do     popover
 * @role   donnee
 * @layer  ui
 * @human  client — module « popover ».
 */
import { useEffect, useId, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Surcouche ancrée.
 *
 * Un panneau accroché à son déclencheur, qui se replace tout seul quand il
 * dépasse.
 *
 * Le repli est le cœur du composant : un panneau ancré en bas d'un bouton situé
 * en bas d'écran sort du cadre, et l'utilisateur ne voit rien. On mesure donc la
 * place disponible et l'on bascule au-dessus si besoin. C'est aussi ce qui
 * distingue une infobulle d'un vrai panneau : l'infobulle peut se permettre de
 * dépasser, un panneau qui contient des commandes, non.
 *
 * Trois obligations d'un panneau interactif, toutes ignorées par la version
 * naïve : fermer à Échap, fermer au clic extérieur, et **rendre le focus au
 * déclencheur** — sans quoi la tabulation repart du haut de la page.
 *
 * À ne pas confondre avec `tooltip` : celle-ci décrit, celui-ci contient. Un
 * panneau avec un bouton dedans ne doit jamais être une infobulle.
 */

export function Popover({
  declencheur,
  children,
  cote = 'bas',
  aligne = 'debut',
  largeur = 260,
  className,
}: {
  /** Reçoit les propriétés à étaler sur votre bouton. */
  declencheur: (p: {
    ref: React.Ref<HTMLButtonElement>;
    onClick: () => void;
    'aria-expanded': boolean;
    'aria-haspopup': 'dialog';
    'aria-controls'?: string;
  }) => ReactNode;
  children: ReactNode;
  cote?: 'haut' | 'bas';
  aligne?: 'debut' | 'fin';
  largeur?: number;
  className?: string;
}) {
  const id = useId();
  const [ouvert, setOuvert] = useState(false);
  const [retourne, setRetourne] = useState(false);
  const bouton = useRef<HTMLButtonElement>(null);
  const panneau = useRef<HTMLDivElement>(null);

  // Le repli : mesure de la place reelle, une fois le panneau pose.
  useEffect(() => {
    if (!ouvert || !bouton.current || !panneau.current) return;
    const b = bouton.current.getBoundingClientRect();
    const h = panneau.current.offsetHeight;
    const dessous = window.innerHeight - b.bottom;
    const dessus = b.top;
    setRetourne(cote === 'bas' ? dessous < h + 12 && dessus > dessous : dessus < h + 12 && dessous > dessus);
  }, [ouvert, cote]);

  useEffect(() => {
    if (!ouvert) return;
    const clavier = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setOuvert(false); bouton.current?.focus(); }
    };
    const dehors = (e: MouseEvent) => {
      const c = e.target as Node;
      if (!panneau.current?.contains(c) && !bouton.current?.contains(c)) setOuvert(false);
    };
    document.addEventListener('keydown', clavier);
    document.addEventListener('mousedown', dehors, true);
    return () => {
      document.removeEventListener('keydown', clavier);
      document.removeEventListener('mousedown', dehors, true);
    };
  }, [ouvert]);

  const enHaut = cote === 'haut' ? !retourne : retourne;

  return (
    <div className={cn('relative inline-block', className)}>
      {declencheur({
        ref: bouton,
        onClick: () => setOuvert((v) => !v),
        'aria-expanded': ouvert,
        'aria-haspopup': 'dialog',
        'aria-controls': ouvert ? id : undefined,
      })}

      {ouvert && (
        <div
          id={id}
          ref={panneau}
          role="dialog"
          aria-label="Panneau"
          style={{ width: largeur }}
          className={cn(
            'absolute z-40 rounded-xl border border-white/12 bg-[#0d0e17] p-4 shadow-2xl',
            enHaut ? 'bottom-full mb-2' : 'top-full mt-2',
            aligne === 'debut' ? 'left-0' : 'right-0',
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}
