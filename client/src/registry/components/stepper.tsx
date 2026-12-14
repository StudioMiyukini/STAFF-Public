/*
 * @id     cmscore.registry_components_stepper
 * @do     definir_types_etape
 * @role   donnee
 * @layer  ui
 * @human  client — module « stepper ».
 */
import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface Etape {
  cle: string;
  libelle: string;
  detail?: string;
}

/**
 * Fil d'étapes, pour un parcours en plusieurs écrans.
 *
 * Il ne décore pas : il répond à « où j'en suis, et combien il reste ». D'où
 * l'`aria-label` qui porte « étape 2 sur 4 » — l'information que les pastilles
 * donnent visuellement et que rien n'annonce autrement.
 *
 * Les étapes franchies portent une coche plutôt que leur numéro : ce qui compte
 * alors n'est plus leur rang mais le fait qu'elles soient faites.
 */
export function Stepper({
  etapes,
  courante,
  className,
}: {
  etapes: Etape[];
  /** Index de l'étape en cours, à partir de 0. */
  courante: number;
  className?: string;
}) {
  return (
    <ol
      aria-label={`Étape ${courante + 1} sur ${etapes.length}`}
      className={cn('flex flex-col gap-0 sm:flex-row sm:items-start', className)}
    >
      {etapes.map((e, i) => {
        const faite = i < courante;
        const active = i === courante;
        return (
          <li key={e.cle} className="flex flex-1 gap-3 sm:flex-col sm:gap-2">
            <div className="flex flex-col items-center sm:w-full sm:flex-row">
              <span
                aria-hidden
                className={cn(
                  'grid size-7 shrink-0 place-items-center rounded-full border text-[12px] font-semibold',
                  faite && 'border-violet-400 bg-violet-500 text-[color:var(--st-ink,#fff)]',
                  active && 'border-violet-400 text-violet-200',
                  !faite && !active && 'border-[color:var(--st-filet,rgba(255,255,255,.12))] text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]',
                )}
              >
                {faite ? <Check className="size-3.5" /> : i + 1}
              </span>
              {i < etapes.length - 1 && (
                <span className={cn('w-px flex-1 sm:h-px sm:w-full', faite ? 'bg-violet-400/60' : 'bg-[color:var(--st-voile,rgba(255,255,255,.04))]')} />
              )}
            </div>
            <div className={cn('pb-6 sm:pb-0', i < etapes.length - 1 && 'sm:pr-4')}>
              <p className={cn('text-[13.5px] font-medium', active ? 'text-[color:var(--st-ink,#fff)]' : faite ? 'text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]' : 'text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]')}>
                {e.libelle}
                {active && <span className="sr-only"> (étape en cours)</span>}
              </p>
              {e.detail && <p className="mt-0.5 text-[12px] text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">{e.detail}</p>}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
