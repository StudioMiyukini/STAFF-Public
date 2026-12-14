/*
 * @id     cmscore.registry_components_select
 * @do     definir_types_option
 * @role   donnee
 * @layer  ui
 * @human  client — module « select ».
 */
import { useId } from 'react';
import type { SelectHTMLAttributes } from 'react';
import { ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Liste déroulante — l'élément natif, habillé.
 *
 * C'est un parti pris, pas une facilité. Une liste déroulante « maison » doit
 * recoder le clavier complet, la saisie au premier caractère, le défilement du
 * pointeur, et perd la roue native sur téléphone — celle que tout le monde sait
 * utiliser. Le natif donne tout cela gratuitement.
 *
 * Ce qu'on ne peut PAS faire avec : filtrer, afficher des options riches,
 * autoriser plusieurs valeurs cochées. Pour ces cas-là, voir `combobox` — qui
 * paie le prix du sur-mesure parce qu'il n'y a pas le choix.
 *
 * Le seul vrai travail ici : la flèche. `appearance: none` retire celle du
 * système, il faut donc la redessiner, et surtout la rendre non cliquable — sans
 * `pointer-events: none` elle avale le clic et la liste ne s'ouvre pas.
 */

export interface Option {
  valeur: string;
  libelle: string;
  desactive?: boolean;
  /** Regroupe les options sous un intertitre. */
  groupe?: string;
}

export function Select({
  label,
  options,
  aide,
  erreur,
  className,
  id: idFourni,
  ...props
}: {
  label: string;
  options: Option[];
  aide?: string;
  erreur?: string;
} & SelectHTMLAttributes<HTMLSelectElement>) {
  const auto = useId();
  const id = idFourni ?? auto;
  const idAide = `${id}-aide`;
  const idErreur = `${id}-erreur`;
  const decrit = [aide ? idAide : null, erreur ? idErreur : null].filter(Boolean).join(' ') || undefined;

  // Les groupes, dans l'ordre d'apparition — pas triés : l'ordre déclaré est
  // une information que le composant n'a pas à réinventer.
  const groupes = [...new Set(options.map((o) => o.groupe))];

  return (
    <div className={cn('grid gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-medium text-white/80">{label}</label>

      <div className="relative">
        <select
          id={id}
          aria-describedby={decrit}
          aria-invalid={erreur ? true : undefined}
          {...props}
          className={cn(
            'w-full appearance-none rounded-lg border bg-white/5 py-2 pl-3 pr-9 text-sm text-white',
            'focus:outline-none focus-visible:border-violet-400/60 focus-visible:ring-2 focus-visible:ring-violet-400/30',
            'disabled:cursor-not-allowed disabled:opacity-45',
            erreur ? 'border-red-400/60' : 'border-white/12',
          )}
        >
          {groupes.map((g) =>
            g == null ? (
              options.filter((o) => o.groupe == null).map((o) => (
                <option key={o.valeur} value={o.valeur} disabled={o.desactive}>{o.libelle}</option>
              ))
            ) : (
              <optgroup key={g} label={g}>
                {options.filter((o) => o.groupe === g).map((o) => (
                  <option key={o.valeur} value={o.valeur} disabled={o.desactive}>{o.libelle}</option>
                ))}
              </optgroup>
            ),
          )}
        </select>

        {/* Sans pointer-events: none, la fleche avale le clic. */}
        <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-white/40" />
      </div>

      {aide && !erreur && <p id={idAide} className="text-[12px] text-white/45">{aide}</p>}
      {erreur && <p id={idErreur} role="alert" className="text-[12px] text-red-400">{erreur}</p>}
    </div>
  );
}
