/*
 * @id     cmscore.registry_components_empty_state
 * @do     empty_state
 * @role   donnee
 * @layer  ui
 * @human  client — module « empty-state ».
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Etat vide.
 *
 * L'ecran le plus neglige d'une application, et le premier que voit un nouvel
 * utilisateur. Il doit dire trois choses : ce qui est vide, POURQUOI, et quoi
 * faire ensuite. « Aucun resultat » seul laisse devant une impasse.
 *
 * D'ou la distinction entre `raison` (rien n'existe encore) et `filtre` (des
 * donnees existent mais la recherche ne rend rien) : les deux appellent des
 * actions opposees — creer, ou effacer le filtre.
 */
export function EmptyState({
  icone,
  titre,
  raison,
  action,
  className,
}: {
  icone?: ReactNode;
  titre: string;
  raison?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center justify-center rounded-2xl border border-dashed border-[color:var(--st-filet,rgba(255,255,255,.12))] px-6 py-12 text-center', className)}>
      {icone && <div className="mb-3 text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">{icone}</div>}
      <h3 className="text-[15px] font-semibold text-[color:var(--st-ink,#fff)]">{titre}</h3>
      {raison && <p className="mt-1.5 max-w-[42ch] text-[13px] leading-relaxed text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]">{raison}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
