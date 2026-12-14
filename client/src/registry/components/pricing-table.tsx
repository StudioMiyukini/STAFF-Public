/*
 * @id     cmscore.registry_components_pricing_table
 * @do     definir_types_offre
 * @role   donnee
 * @layer  ui
 * @human  client — module « pricing-table ».
 */
import { useId, useState } from 'react';
import type { ReactNode } from 'react';
import { Check, Minus } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Grille tarifaire.
 *
 * Trois choses qu'une grille de prix doit faire et que la plupart ratent.
 *
 * **Afficher l'économie réelle, calculée.** « −20 % » écrit en dur dérive dès
 * qu'un prix change. Ici la remise se déduit des deux montants : elle ne peut
 * pas mentir.
 *
 * **Dire ce qui est absent, pas seulement ce qui est présent.** Une ligne
 * manquante laisse le doute ; un tiret explicite le lève. Chaque état porte un
 * libellé — « inclus » ou « non inclus » — parce qu'une coche verte et un tiret
 * gris ne se distinguent pas à l'oreille.
 *
 * **Marquer l'offre conseillée sans la faire déborder.** L'accent passe par la
 * bordure et l'étiquette, pas par une mise à l'échelle : une carte agrandie
 * décale la grille et casse l'alignement des lignes.
 */

export interface Offre {
  cle: string;
  nom: string;
  /** Prix mensuel en facturation mensuelle. */
  mensuel: number;
  /** Prix mensuel en facturation annuelle. La remise s'en déduit. */
  annuel: number;
  description?: string;
  /** `true` inclus, `false` absent, une chaîne pour une valeur chiffrée. */
  points: { libelle: string; valeur: boolean | string }[];
  action: ReactNode;
  conseillee?: boolean;
  devise?: string;
}

export function PricingTable({
  offres,
  className,
}: {
  offres: Offre[];
  className?: string;
}) {
  const nom = useId();
  const [annuel, setAnnuel] = useState(true);

  // La remise se calcule : ecrite en dur, elle derive au premier changement.
  const remises = offres
    .filter((o) => o.mensuel > 0)
    .map((o) => Math.round((1 - o.annuel / o.mensuel) * 100));
  const remise = remises.length ? Math.max(...remises) : 0;

  return (
    <div className={className}>
      <fieldset className="mb-8 flex justify-center">
        <legend className="sr-only">Périodicité de facturation</legend>
        <div className="flex items-center gap-1 rounded-full border border-[color:var(--st-filet,rgba(255,255,255,.12))] bg-[color:var(--st-voile,rgba(255,255,255,.04))] p-1">
          {[
            { v: false, l: 'Mensuel' },
            { v: true, l: 'Annuel' },
          ].map((o) => (
            <label
              key={o.l}
              className={cn(
                'cursor-pointer rounded-full px-4 py-1.5 text-[13px] transition-colors',
                'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-violet-400',
                annuel === o.v ? 'bg-[color:var(--st-voile,rgba(255,255,255,.04))] text-[color:var(--st-ink,#fff)]' : 'text-[color:var(--st-ink-doux,rgba(255,255,255,.62))] hover:text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]',
              )}
            >
              <input
                type="radio"
                name={nom}
                checked={annuel === o.v}
                onChange={() => setAnnuel(o.v)}
                className="sr-only"
              />
              {o.l}
              {o.v && remise > 0 && <span className="ml-2 text-[11.5px] text-emerald-400">−{remise} %</span>}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-5 md:grid-cols-3">
        {offres.map((o) => {
          const prix = annuel ? o.annuel : o.mensuel;
          return (
            <div
              key={o.cle}
              className={cn(
                'flex flex-col rounded-2xl border bg-[color:var(--st-voile,rgba(255,255,255,.04))] p-6',
                // L'accent ne change pas la taille : la grille reste alignee.
                o.conseillee ? 'border-violet-400/50 ring-1 ring-violet-400/25' : 'border-[color:var(--st-filet,rgba(255,255,255,.12))]',
              )}
            >
              <div className="flex items-baseline gap-2">
                <h3 className="text-[15px] font-semibold text-[color:var(--st-ink,#fff)]">{o.nom}</h3>
                {o.conseillee && (
                  <span className="rounded-full bg-violet-500/20 px-2 py-0.5 text-[10.5px] uppercase tracking-wide text-violet-200">
                    conseillée
                  </span>
                )}
              </div>
              {o.description && <p className="mt-1.5 text-[13px] text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]">{o.description}</p>}

              <p className="mt-5 flex items-baseline gap-1.5">
                <span className="text-[2rem] font-bold tabular-nums leading-none text-[color:var(--st-ink,#fff)]">
                  {prix.toLocaleString('fr-FR')}&nbsp;{o.devise ?? '€'}
                </span>
                <span className="text-[13px] text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">/ mois</span>
              </p>
              <p className="mt-1 text-[11.5px] text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">
                {annuel ? `facturé ${(prix * 12).toLocaleString('fr-FR')} ${o.devise ?? '€'} par an` : 'sans engagement'}
              </p>

              <div className="mt-6">{o.action}</div>

              <ul className="mt-6 space-y-2.5 border-t border-[color:var(--st-filet,rgba(255,255,255,.12))] pt-5">
                {o.points.map((p) => {
                  const absent = p.valeur === false;
                  return (
                    <li key={p.libelle} className="flex items-start gap-2.5 text-[13px]">
                      {absent ? (
                        <Minus aria-hidden className="mt-0.5 size-4 shrink-0 text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]" />
                      ) : (
                        <Check aria-hidden className="mt-0.5 size-4 shrink-0 text-emerald-400" />
                      )}
                      <span className={absent ? 'text-[color:var(--st-ink-faible,rgba(255,255,255,.4))] line-through' : 'text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]'}>
                        {p.libelle}
                        {typeof p.valeur === 'string' && <span className="ml-1.5 text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">— {p.valeur}</span>}
                      </span>
                      {/* La coche et le tiret ne se distinguent pas a l'oreille. */}
                      <span className="sr-only">{absent ? ' : non inclus' : ' : inclus'}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
