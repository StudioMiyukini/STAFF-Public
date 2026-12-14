/*
 * @id     cmscore.registry_components_accordion
 * @do     definir_types_panneau
 * @role   donnee
 * @layer  ui
 * @human  client — module « accordion ».
 */
import { ChevronDown } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export interface Panneau {
  cle: string;
  titre: ReactNode;
  contenu: ReactNode;
  ouvertParDefaut?: boolean;
}

/**
 * Accordeon, bati sur `<details>` / `<summary>`.
 *
 * L'element natif donne gratuitement ce qu'une version maison doit recoder :
 * l'etat plie/deplie annonce aux lecteurs d'ecran, l'ouverture au clavier, et
 * surtout la **recherche du navigateur** — Ctrl+F ouvre un panneau replie pour
 * y montrer le resultat. Une div avec un `useState` cache le texte a Ctrl+F,
 * ce qui transforme une FAQ en cul-de-sac.
 *
 * Le `name` partage rend les panneaux exclusifs : ouvrir l'un referme l'autre,
 * sans une ligne de JavaScript.
 */
export function Accordion({
  panneaux,
  exclusif = false,
  className,
}: {
  panneaux: Panneau[];
  /** Un seul panneau ouvert a la fois. */
  exclusif?: boolean;
  className?: string;
}) {
  const nom = exclusif ? `accordeon-${Math.random().toString(36).slice(2, 8)}` : undefined;

  return (
    <div className={cn('divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10', className)}>
      {panneaux.map((p) => (
        <details key={p.cle} name={nom} open={p.ouvertParDefaut} className="group bg-white/[0.02]">
          <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3.5 text-[14px] font-medium text-white/85 transition-colors hover:bg-white/[0.04] [&::-webkit-details-marker]:hidden">
            <span className="min-w-0 flex-1">{p.titre}</span>
            <ChevronDown className="size-4 shrink-0 text-white/40 transition-transform group-open:rotate-180" />
          </summary>
          <div className="px-4 pb-4 text-[13.5px] leading-relaxed text-white/60">{p.contenu}</div>
        </details>
      ))}
    </div>
  );
}
