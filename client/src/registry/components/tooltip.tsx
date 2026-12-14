/*
 * @id     cmscore.registry_components_tooltip
 * @do     tooltip
 * @role   donnee
 * @layer  ui
 * @human  client — module « tooltip ».
 */
import { useId, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Infobulle.
 *
 * Elle apparait au survol ET au focus : une infobulle qui ne repond qu'a la
 * souris n'existe pas pour qui navigue au clavier. Echap la referme, comme le
 * demande le motif ARIA — sans cela, elle peut masquer ce qu'on cherchait a
 * lire en dessous.
 *
 * Sur ecran tactile il n'y a pas de survol : le contenu de l'infobulle ne doit
 * donc JAMAIS etre la seule source d'une information necessaire. C'est un
 * complement, pas un endroit ou ranger l'essentiel.
 */
export function Tooltip({
  contenu,
  children,
  cote = 'haut',
  className,
}: {
  contenu: ReactNode;
  children: ReactNode;
  cote?: 'haut' | 'bas';
  className?: string;
}) {
  const id = useId();
  const [visible, setVisible] = useState(false);

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
      onKeyDown={(e) => { if (e.key === 'Escape') setVisible(false); }}
    >
      <span aria-describedby={visible ? id : undefined}>{children}</span>
      <span
        id={id}
        role="tooltip"
        className={cn(
          'pointer-events-none absolute left-1/2 z-50 w-max max-w-56 -translate-x-1/2 rounded-lg border border-white/12 bg-[#0d0f1a] px-2.5 py-1.5 text-[12px] text-white/85 shadow-xl transition-opacity',
          cote === 'haut' ? 'bottom-[calc(100%+6px)]' : 'top-[calc(100%+6px)]',
          visible ? 'opacity-100' : 'opacity-0',
          className,
        )}
      >
        {contenu}
      </span>
    </span>
  );
}
