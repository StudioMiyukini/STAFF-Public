/*
 * @id     cmscore.registry_components_testimonial_wall
 * @do     definir_types_temoignage
 * @role   donnee
 * @layer  ui
 * @human  client — module « testimonial-wall ».
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Mur de témoignages.
 *
 * Des citations en colonnes de hauteurs inégales. Trois points.
 *
 * **`columns` plutôt qu'une grille.** Une grille impose des rangées et laisse
 * des trous sous les citations courtes ; le multi-colonnes remplit
 * verticalement. La contrepartie, à connaître : l'ordre de lecture suit les
 * colonnes, donc le contenu doit rester **indépendant de l'ordre** — ce qui est
 * le cas de témoignages, et ne l'est pas d'une suite d'étapes.
 *
 * **`break-inside: avoid`.** Sans lui, une citation se coupe en deux d'une
 * colonne à l'autre — le défaut visuel classique de ce motif.
 *
 * **`<blockquote>` et `<cite>`, pas des `<div>`.** Ces éléments existent
 * exactement pour ça : ils attribuent la parole à quelqu'un, ce qu'aucune classe
 * ne fait.
 */

export interface Temoignage {
  cle: string;
  citation: ReactNode;
  auteur: string;
  role?: string;
  /** Note sur 5. Affichée en toutes lettres pour qui écoute. */
  note?: number;
  avatar?: ReactNode;
}

export function TestimonialWall({
  temoignages,
  colonnes = 3,
  className,
}: {
  temoignages: Temoignage[];
  colonnes?: 2 | 3;
  className?: string;
}) {
  return (
    <div
      className={cn('gap-5 [column-fill:balance]', colonnes === 3 ? 'sm:columns-2 lg:columns-3' : 'sm:columns-2', className)}
    >
      {temoignages.map((t) => (
        <figure
          key={t.cle}
          // Sans cela, une citation se coupe d'une colonne a l'autre.
          className="mb-5 break-inside-avoid rounded-2xl border border-[color:var(--st-filet,rgba(255,255,255,.12))] bg-[color:var(--st-voile,rgba(255,255,255,.04))] p-5"
        >
          {t.note != null && (
            <p className="mb-3">
              <span aria-hidden className="text-[13px] tracking-widest text-amber-400">
                {'★'.repeat(Math.round(t.note))}
                <span className="text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">{'★'.repeat(5 - Math.round(t.note))}</span>
              </span>
              <span className="sr-only">{t.note} sur 5</span>
            </p>
          )}

          <blockquote className="text-[13.5px] leading-relaxed text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]">{t.citation}</blockquote>

          <figcaption className="mt-4 flex items-center gap-3 border-t border-[color:var(--st-filet,rgba(255,255,255,.12))] pt-4">
            {t.avatar && <span className="shrink-0">{t.avatar}</span>}
            <span className="min-w-0">
              <cite className="block truncate text-[13px] font-medium not-italic text-[color:var(--st-ink,#fff)]">{t.auteur}</cite>
              {t.role && <span className="block truncate text-[12px] text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">{t.role}</span>}
            </span>
          </figcaption>
        </figure>
      ))}
    </div>
  );
}
