/*
 * @id     cmscore.registry_components_segmented_control
 * @do     definir_types_segment
 * @role   donnee
 * @layer  ui
 * @human  client — module « segmented-control ».
 */
import { useId, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Contrôle segmenté.
 *
 * Le sélecteur à deux ou quatre choix des barres d'outils. Deux points le
 * séparent d'une rangée de boutons qui lui ressemble.
 *
 * **C'est un groupe de radios.** Les flèches parcourent le groupe, la sélection
 * est annoncée « 2 sur 4 », et le formulaire environnant reçoit la valeur sans
 * un octet de JavaScript. Une rangée de `<button>` n'a rien de tout cela.
 *
 * **La pastille active glisse.** Un seul élément mobile, positionné en mesurant
 * l'option choisie — et non un fond appliqué à chaque bouton. C'est ce qui donne
 * le déplacement continu au lieu d'un saut, et ça ne coûte qu'une mesure au
 * changement.
 *
 * `useLayoutEffect` et non `useEffect` : la mesure doit précéder la peinture,
 * sinon la pastille apparaît d'abord au mauvais endroit avant de se recaler.
 */

export interface Segment<T extends string> {
  valeur: T;
  libelle: ReactNode;
  /** Nom prononçable, si le libellé est une icône. */
  titre?: string;
  desactive?: boolean;
}

export function SegmentedControl<T extends string>({
  label,
  valeur,
  segments,
  onChange,
  pleineLargeur,
  className,
}: {
  label: string;
  valeur: T;
  segments: Segment<T>[];
  onChange: (v: T) => void;
  pleineLargeur?: boolean;
  className?: string;
}) {
  const nom = useId();
  const cadre = useRef<HTMLDivElement>(null);
  const [pastille, setPastille] = useState<{ x: number; l: number } | null>(null);

  useLayoutEffect(() => {
    const actif = cadre.current?.querySelector<HTMLElement>('[data-actif="true"]');
    if (!actif || !cadre.current) return;
    const a = actif.getBoundingClientRect();
    const c = cadre.current.getBoundingClientRect();
    setPastille({ x: a.left - c.left, l: a.width });
  }, [valeur, segments.length]);

  return (
    <fieldset className={cn('inline-block', pleineLargeur && 'w-full', className)}>
      <legend className="sr-only">{label}</legend>
      <div
        ref={cadre}
        className={cn('relative flex gap-0.5 rounded-lg border border-white/10 bg-black/30 p-0.5', pleineLargeur && 'w-full')}
      >
        {/* Un seul element mobile : d'ou le glissement plutot que le saut. */}
        {pastille && (
          <span
            aria-hidden
            className="absolute inset-y-0.5 rounded-md bg-white/12 transition-[left,width] duration-200 motion-reduce:transition-none"
            style={{ left: pastille.x, width: pastille.l }}
          />
        )}

        {segments.map((s) => (
          <label
            key={s.valeur}
            data-actif={s.valeur === valeur}
            title={s.titre}
            className={cn(
              'relative z-[1] cursor-pointer select-none rounded-md px-3 py-1.5 text-center text-[13px] transition-colors',
              'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-1 has-[:focus-visible]:outline-violet-400',
              pleineLargeur && 'flex-1',
              s.desactive && 'cursor-not-allowed opacity-35',
              s.valeur === valeur ? 'text-white' : 'text-white/50 hover:text-white/80',
            )}
          >
            <input
              type="radio"
              name={nom}
              value={s.valeur}
              checked={s.valeur === valeur}
              disabled={s.desactive}
              onChange={() => onChange(s.valeur)}
              className="sr-only"
            />
            {s.libelle}
            {s.titre && <span className="sr-only">{s.titre}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
