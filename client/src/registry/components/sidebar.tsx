/*
 * @id     cmscore.registry_components_sidebar
 * @do     definir_types_entree_barre
 * @role   donnee
 * @layer  ui
 * @human  client — module « sidebar ».
 */
import { useState } from 'react';
import type { ReactNode } from 'react';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Barre latérale d'application, repliable.
 *
 * Repliée, elle ne garde que les icônes. C'est là que le motif se rate presque
 * toujours : **une icône seule n'est pas un libellé**. Chaque entrée conserve
 * donc son texte dans le flux accessible, et une infobulle le rend au survol —
 * l'espace gagné à l'écran ne se paie pas en information perdue.
 *
 * La largeur passe par une variable CSS et non par un état de classe : la
 * transition est alors une seule propriété animée, et le contenu voisin suit
 * sans calcul.
 *
 * L'entrée courante porte `aria-current="page"`. Une simple couleur de fond ne
 * dit rien à qui n'y voit pas — et rien non plus à qui distingue mal les
 * teintes.
 */

export interface EntreeBarre {
  cle: string;
  libelle: string;
  icone: ReactNode;
  href?: string;
  onClick?: () => void;
  actif?: boolean;
  /** Pastille de compte, à droite. Masquée quand la barre est repliée. */
  compte?: number;
}

export function Sidebar({
  entrees,
  marque,
  pied,
  replieeParDefaut = false,
  className,
}: {
  entrees: EntreeBarre[];
  marque?: ReactNode;
  pied?: ReactNode;
  replieeParDefaut?: boolean;
  className?: string;
}) {
  const [repliee, setRepliee] = useState(replieeParDefaut);

  return (
    <nav
      aria-label="Navigation principale"
      style={{ ['--barre' as string]: repliee ? '4.25rem' : '15rem' }}
      className={cn(
        'flex h-full flex-col border-r border-white/10 bg-[#0b0c14] transition-[width] duration-200 motion-reduce:transition-none',
        'w-[var(--barre)]',
        className,
      )}
    >
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-white/10 px-3">
        {!repliee && <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-white">{marque}</span>}
        <button
          type="button"
          onClick={() => setRepliee((v) => !v)}
          aria-label={repliee ? 'Déplier la barre latérale' : 'Replier la barre latérale'}
          aria-expanded={!repliee}
          className="grid size-9 shrink-0 place-items-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400"
        >
          {repliee ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
        </button>
      </div>

      <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto p-2">
        {entrees.map((e) => {
          const Balise = e.href ? 'a' : 'button';
          return (
            <li key={e.cle}>
              <Balise
                {...(e.href ? { href: e.href } : { type: 'button' as const })}
                onClick={e.onClick}
                aria-current={e.actif ? 'page' : undefined}
                title={repliee ? e.libelle : undefined}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-[13.5px] transition-colors',
                  'focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400',
                  e.actif ? 'bg-violet-500/20 text-white' : 'text-white/60 hover:bg-white/8 hover:text-white',
                )}
              >
                <span aria-hidden className="grid size-5 shrink-0 place-items-center">{e.icone}</span>
                {/* Le libelle reste dans le flux accessible meme replie : une
                    icone seule n'est pas un nom. */}
                <span className={cn('min-w-0 flex-1 truncate text-left', repliee && 'sr-only')}>{e.libelle}</span>
                {e.compte != null && !repliee && (
                  <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[11px] tabular-nums text-white/60">
                    {e.compte}
                  </span>
                )}
              </Balise>
            </li>
          );
        })}
      </ul>

      {pied && <div className={cn('shrink-0 border-t border-white/10 p-3', repliee && 'px-2')}>{pied}</div>}
    </nav>
  );
}
