import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Grille bento : des tuiles de tailles inegales qui se rangent seules.
 *
 * L'erreur courante est de fixer une hauteur par tuile, ce qui casse des que le
 * texte deborde. Ici chaque tuile declare seulement combien de colonnes et de
 * rangees elle occupe ; la hauteur vient du contenu, et `auto-rows` donne le
 * rythme. Sur telephone, tout retombe sur une colonne — une grille asymetrique
 * a 390 px n'est plus une composition, c'est un empilement illisible.
 */
/*
 * @id     cmscore.kit_bentoGrid
 * @do     disposer_grille_bento
 * @role   ui
 * @layer  ui
 * @human  Grille « bento » : mosaïque de cartes de tailles variées.
 */
export function BentoGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 [grid-auto-rows:minmax(11rem,auto)]', className)}>
      {children}
    </div>
  );
}

export function BentoTile({
  children,
  className,
  colonnes = 1,
  rangees = 1,
  titre,
  description,
  icone,
}: {
  children?: ReactNode;
  className?: string;
  /** Largeur en colonnes, a partir de `sm`. */
  colonnes?: 1 | 2 | 3;
  rangees?: 1 | 2;
  titre?: string;
  description?: string;
  icone?: ReactNode;
}) {
  return (
    <div
      className={cn(
        'group relative overflow-hidden rounded-2xl border border-[color:var(--st-filet,rgba(255,255,255,.12))] bg-[color:var(--st-voile,rgba(255,255,255,.04))] p-5 transition-colors hover:border-[color:var(--st-filet,rgba(255,255,255,.12))]',
        colonnes === 2 && 'sm:col-span-2',
        colonnes === 3 && 'sm:col-span-2 lg:col-span-3',
        rangees === 2 && 'sm:row-span-2',
        className,
      )}
    >
      {icone && <div className="mb-3 text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]">{icone}</div>}
      {titre && <h3 className="text-[15px] font-semibold text-[color:var(--st-ink,#fff)]">{titre}</h3>}
      {description && <p className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]">{description}</p>}
      {children}
    </div>
  );
}
