/*
 * @id     cmscore.registry_components_field
 * @do     field
 * @role   donnee
 * @layer  ui
 * @human  client — module « field ».
 */
import { useId, type ReactNode, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/cn';

/**
 * Champ de formulaire : etiquette, aide, erreur.
 *
 * C'est le composant le plus recopie de tous, et presque toujours mal cable.
 * Trois liaisons sont faites ici et manquent ailleurs :
 *
 *   • `htmlFor` / `id` relies par un identifiant genere — sans quoi cliquer
 *     l'etiquette ne place pas le curseur dans le champ ;
 *   • `aria-describedby` pointe vers l'aide ET l'erreur, pour qu'un lecteur
 *     d'ecran les annonce apres le libelle ;
 *   • `aria-invalid`, qui est ce qui signale reellement l'erreur — la bordure
 *     rouge seule ne dit rien a qui ne voit pas.
 *
 * L'erreur est annoncee en `role="alert"` : elle apparait apres coup, souvent
 * loin du regard.
 */
export function Field({
  label,
  aide,
  erreur,
  requis,
  className,
  children,
  ...props
}: {
  label: string;
  aide?: ReactNode;
  erreur?: string;
  requis?: boolean;
  className?: string;
  /** Champ personnalise. Absent = `<input>` standard. */
  children?: (p: { id: string; 'aria-describedby'?: string; 'aria-invalid'?: boolean }) => ReactNode;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'children'>) {
  const id = useId();
  const idAide = `${id}-aide`;
  const idErreur = `${id}-erreur`;
  const decrit = [aide ? idAide : null, erreur ? idErreur : null].filter(Boolean).join(' ') || undefined;
  const liaison = { id, 'aria-describedby': decrit, 'aria-invalid': erreur ? true : undefined };

  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-medium text-white/80">
        {label}
        {requis && <span className="ml-1 text-red-400" aria-hidden>*</span>}
        {requis && <span className="sr-only"> (requis)</span>}
      </label>

      {children ? children(liaison) : (
        <input
          {...liaison}
          {...props}
          className={cn(
            'min-h-11 rounded-lg border bg-white/5 px-3 text-[14px] text-white placeholder:text-white/30',
            'focus:outline-none focus:ring-2 focus:ring-violet-400/50',
            erreur ? 'border-red-400/60' : 'border-white/12',
          )}
        />
      )}

      {aide && !erreur && <p id={idAide} className="text-[12px] text-white/45">{aide}</p>}
      {erreur && <p id={idErreur} role="alert" className="text-[12px] text-red-400">{erreur}</p>}
    </div>
  );
}
