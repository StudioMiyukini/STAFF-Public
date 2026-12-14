/*
 * @id     cmscore.registry_components_tabs
 * @do     definir_types_onglet
 * @role   donnee
 * @layer  ui
 * @human  client — module « tabs ».
 */
import { useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface Onglet {
  cle: string;
  libelle: ReactNode;
  contenu: ReactNode;
  desactive?: boolean;
}

/**
 * Onglets, au clavier comme a la souris.
 *
 * Le motif ARIA impose un « tabindex glissant » : un SEUL onglet est
 * atteignable a la tabulation, et les fleches deplacent la selection. Une
 * rangee de boutons ordinaires oblige a tabuler autant de fois qu'il y a
 * d'onglets avant d'atteindre le contenu — ce qui rend une interface a huit
 * onglets penible pour qui n'utilise pas de souris.
 *
 * Home et Fin sautent aux extremites, et la boucle repart au debut : c'est ce
 * que les utilisateurs de clavier attendent, sans y penser.
 */
export function Tabs({
  onglets,
  defaut,
  className,
}: {
  onglets: Onglet[];
  defaut?: string;
  className?: string;
}) {
  const base = useId();
  const [actif, setActif] = useState(defaut ?? onglets[0]?.cle ?? '');
  const refs = useRef<Record<string, HTMLButtonElement | null>>({});

  const utilisables = onglets.filter((o) => !o.desactive);

  const naviguer = (e: React.KeyboardEvent) => {
    const i = utilisables.findIndex((o) => o.cle === actif);
    if (i === -1) return;
    let suivant: string | undefined;
    if (e.key === 'ArrowRight') suivant = utilisables[(i + 1) % utilisables.length]?.cle;
    if (e.key === 'ArrowLeft') suivant = utilisables[(i - 1 + utilisables.length) % utilisables.length]?.cle;
    if (e.key === 'Home') suivant = utilisables[0]?.cle;
    if (e.key === 'End') suivant = utilisables[utilisables.length - 1]?.cle;
    if (!suivant) return;
    e.preventDefault();
    setActif(suivant);
    refs.current[suivant]?.focus();
  };

  return (
    <div className={className}>
      <div role="tablist" onKeyDown={naviguer} className="flex gap-1 overflow-x-auto border-b border-white/10">
        {onglets.map((o) => {
          const est = o.cle === actif;
          return (
            <button
              key={o.cle}
              ref={(el) => { refs.current[o.cle] = el; }}
              role="tab"
              id={`${base}-tab-${o.cle}`}
              aria-selected={est}
              aria-controls={`${base}-panneau-${o.cle}`}
              tabIndex={est ? 0 : -1}
              disabled={o.desactive}
              onClick={() => setActif(o.cle)}
              className={cn(
                'relative shrink-0 px-4 py-2.5 text-[13.5px] transition-colors disabled:opacity-40',
                est ? 'font-medium text-white' : 'text-white/50 hover:text-white/80',
              )}
            >
              {o.libelle}
              {est && <span className="absolute inset-x-2 -bottom-px h-0.5 rounded bg-violet-400" />}
            </button>
          );
        })}
      </div>

      {onglets.map((o) => (
        <div
          key={o.cle}
          role="tabpanel"
          id={`${base}-panneau-${o.cle}`}
          aria-labelledby={`${base}-tab-${o.cle}`}
          hidden={o.cle !== actif}
          tabIndex={0}
          className="pt-4 focus:outline-none"
        >
          {o.cle === actif && o.contenu}
        </div>
      ))}
    </div>
  );
}
