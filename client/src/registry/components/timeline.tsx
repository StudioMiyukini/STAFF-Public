/*
 * @id     cmscore.registry_components_timeline
 * @do     definir_types_etape_timeline
 * @role   donnee
 * @layer  ui
 * @human  client — module « timeline ».
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface EtapeTimeline {
  /** Date ou periode, affichee en colonne. */
  date: string;
  titre: string;
  description?: ReactNode;
  /** Met l'etape en avant : poste actuel, projet en cours. */
  actuel?: boolean;
}

/**
 * Frise verticale — parcours, experiences, historique de version.
 *
 * Le trait est dessine par une bordure sur la liste, pas par un
 * pseudo-element par etape : il reste donc continu meme quand une etape
 * s'etire, et il n'y a rien a recalculer.
 */
export function Timeline({ etapes, className }: { etapes: EtapeTimeline[]; className?: string }) {
  return (
    <ol className={cn('relative ml-2 border-l border-[color:var(--st-filet,rgba(255,255,255,.12))] pl-6', className)}>
      {etapes.map((e, i) => (
        <li key={`${e.date}-${i}`} className="relative pb-7 last:pb-0">
          <span
            className={cn(
              'absolute -left-[1.845rem] top-1 grid size-3 place-items-center rounded-full ring-4 ring-[#07080f]',
              e.actuel ? 'bg-violet-400' : 'bg-[color:var(--st-voile,rgba(255,255,255,.04))]',
            )}
          >
            {e.actuel && <span className="absolute size-3 animate-ping rounded-full bg-violet-400 opacity-60" />}
          </span>
          <div className="font-mono text-[11.5px] uppercase tracking-wide text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">{e.date}</div>
          <h3 className="mt-1 text-[15px] font-semibold text-[color:var(--st-ink,#fff)]">{e.titre}</h3>
          {e.description && <div className="mt-1.5 text-[13px] leading-relaxed text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]">{e.description}</div>}
        </li>
      ))}
    </ol>
  );
}
