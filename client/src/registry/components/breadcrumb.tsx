/*
 * @id     cmscore.registry_components_breadcrumb
 * @do     definir_types_miette
 * @role   donnee
 * @layer  ui
 * @human  client — module « breadcrumb ».
 */
import { ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface Miette {
  libelle: string;
  href?: string;
}

/**
 * Fil d'Ariane.
 *
 * Trois details qui le rendent correct plutot que decoratif :
 *
 *   • un `<nav aria-label>` : sans libelle, un lecteur d'ecran annonce
 *     « navigation » sans dire laquelle, sur une page qui en compte trois ;
 *   • `aria-current="page"` sur le dernier element, qui n'est pas un lien —
 *     un lien vers la page courante n'a aucun sens ;
 *   • les chevrons en `aria-hidden` : ils sont decoratifs, et sans cela on
 *     entend « chevron droit » entre chaque niveau.
 */
export function Breadcrumb({ miettes, className }: { miettes: Miette[]; className?: string }) {
  return (
    <nav aria-label="Fil d'Ariane" className={className}>
      <ol className="flex flex-wrap items-center gap-1 text-[13px]">
        {miettes.map((m, i) => {
          const dernier = i === miettes.length - 1;
          return (
            <li key={`${m.libelle}-${i}`} className="flex items-center gap-1">
              {m.href && !dernier ? (
                <a href={m.href} className="rounded px-1.5 py-0.5 text-white/55 transition-colors hover:bg-white/10 hover:text-white">
                  {m.libelle}
                </a>
              ) : (
                <span aria-current={dernier ? 'page' : undefined} className={cn('px-1.5 py-0.5', dernier ? 'font-medium text-white' : 'text-white/55')}>
                  {m.libelle}
                </span>
              )}
              {!dernier && <ChevronRight aria-hidden className="size-3.5 text-white/25" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
