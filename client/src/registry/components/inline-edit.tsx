/*
 * @id     cmscore.registry_components_inline_edit
 * @do     inline_edit
 * @role   donnee
 * @layer  ui
 * @human  client — module « inline-edit ».
 */
import { useEffect, useRef, useState } from 'react';
import { Pencil } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Édition sur place.
 *
 * Le motif des outils où l'on renomme un titre en cliquant dessus. Trois règles
 * décident s'il est agréable ou pénible.
 *
 * **Le déclencheur est un bouton.** Un `<span>` avec un `onClick` n'est ni
 * atteignable au clavier, ni annoncé comme actionnable. C'est ce qui rend la
 * plupart de ces champs invisibles à la tabulation.
 *
 * **Échap annule, Entrée valide.** Sans annulation, une frappe accidentelle
 * écrase une valeur sans recours — et la perte est silencieuse.
 *
 * **La boîte ne change pas de taille au basculement.** Le champ hérite de la
 * typographie du texte affiché ; sinon la mise en page saute à chaque clic, ce
 * qui donne l'impression que quelque chose a cassé.
 */

export function InlineEdit({
  valeur,
  onChange,
  label,
  placeholder = 'Sans titre',
  multiligne = false,
  className,
}: {
  valeur: string;
  onChange: (v: string) => void;
  /** Ce qu'annonce le bouton : « Modifier le titre du projet ». */
  label: string;
  placeholder?: string;
  multiligne?: boolean;
  className?: string;
}) {
  const [edition, setEdition] = useState(false);
  const [brouillon, setBrouillon] = useState(valeur);
  const champ = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  const declencheur = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (edition) {
      champ.current?.focus();
      champ.current?.select();
    }
  }, [edition]);

  const valider = () => {
    const v = brouillon.trim();
    if (v && v !== valeur) onChange(v);
    else setBrouillon(valeur);
    setEdition(false);
    // Le focus revient d'ou il venait : sans cela il retombe sur le <body> et
    // la navigation au clavier repart du haut de la page.
    requestAnimationFrame(() => declencheur.current?.focus());
  };

  const annuler = () => {
    setBrouillon(valeur);
    setEdition(false);
    requestAnimationFrame(() => declencheur.current?.focus());
  };

  const commun = {
    ref: champ,
    value: brouillon,
    'aria-label': label,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setBrouillon(e.target.value),
    onBlur: valider,
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === 'Escape') { e.preventDefault(); annuler(); }
      if (e.key === 'Enter' && (!multiligne || e.metaKey || e.ctrlKey)) { e.preventDefault(); valider(); }
    },
    className: cn(
      'w-full resize-none rounded-md border border-violet-400/60 bg-white/[0.06] px-2 py-1',
      'font-[inherit] text-[inherit] leading-[inherit] text-white focus:outline-none',
    ),
  };

  if (edition) {
    return (
      <div className={className}>
        {multiligne ? <textarea {...commun} rows={3} /> : <input {...commun} />}
        <p className="mt-1 text-[11.5px] text-white/35">
          Entrée pour valider, Échap pour annuler.
        </p>
      </div>
    );
  }

  return (
    <button
      ref={declencheur}
      type="button"
      aria-label={label}
      onClick={() => { setBrouillon(valeur); setEdition(true); }}
      className={cn(
        'group inline-flex max-w-full items-center gap-2 rounded-md border border-transparent px-2 py-1 text-left',
        'font-[inherit] text-[inherit] leading-[inherit] text-white',
        'hover:border-white/15 hover:bg-white/[0.04]',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400',
        className,
      )}
    >
      <span className={cn('min-w-0 truncate', !valeur && 'text-white/35')}>{valeur || placeholder}</span>
      <Pencil aria-hidden className="size-3.5 shrink-0 text-white/0 transition-colors group-hover:text-white/45 group-focus-visible:text-white/45" />
    </button>
  );
}
