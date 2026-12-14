/*
 * @id     cmscore.registry_components_combobox
 * @do     definir_types_option_combo
 * @role   donnee
 * @layer  ui
 * @human  client — module « combobox ».
 */
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Champ à liste filtrante.
 *
 * Le seul cas où recoder une liste déroulante se justifie : quand il faut
 * **filtrer**. Le natif ne sait pas le faire, et au-delà d'une trentaine
 * d'options une liste sans filtre devient inutilisable.
 *
 * Le motif ARIA impose une chose contre-intuitive et souvent oubliée : le focus
 * **reste dans le champ de saisie**. Il ne descend jamais dans la liste. C'est
 * `aria-activedescendant` qui désigne l'option courante — ce qui permet de
 * continuer à taper tout en naviguant aux flèches. Une implémentation qui
 * déplace réellement le focus casse la frappe dès la première flèche.
 *
 * La comparaison passe par une normalisation sans accents : personne ne tape
 * « Éclair » avec l'accent dans un champ de recherche.
 */

export interface OptionCombo {
  valeur: string;
  libelle: string;
  /** Mots supplémentaires pour la recherche, invisibles à l'écran. */
  alias?: string[];
  detail?: string;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function Combobox({
  label,
  options,
  valeur,
  onChange,
  placeholder = 'Rechercher…',
  vide = 'Aucun résultat.',
  className,
}: {
  label: string;
  options: OptionCombo[];
  valeur?: string;
  onChange: (v: string) => void;
  placeholder?: string;
  vide?: string;
  className?: string;
}) {
  const base = useId();
  const [ouvert, setOuvert] = useState(false);
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const boite = useRef<HTMLDivElement>(null);
  const liste = useRef<HTMLUListElement>(null);

  const choisie = options.find((o) => o.valeur === valeur);
  const resultats = useMemo(() => {
    const n = norm(q.trim());
    if (!n) return options;
    return options.filter((o) => norm([o.libelle, o.detail ?? '', (o.alias ?? []).join(' ')].join(' ')).includes(n));
  }, [q, options]);

  useEffect(() => { setI(0); }, [q]);

  // Fermeture au clic extérieur : on écoute la phase de capture, sinon un
  // gestionnaire qui appelle stopPropagation nous prive de l'événement.
  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: MouseEvent) => {
      if (boite.current && !boite.current.contains(e.target as Node)) setOuvert(false);
    };
    document.addEventListener('mousedown', dehors, true);
    return () => document.removeEventListener('mousedown', dehors, true);
  }, [ouvert]);

  // L'option active doit rester visible sans déplacer le focus.
  useEffect(() => {
    liste.current?.querySelector('[data-actif="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [i, ouvert]);

  const valider = (v: string) => { onChange(v); setOuvert(false); setQ(''); };

  return (
    <div ref={boite} className={cn('relative grid gap-1.5', className)}>
      <label htmlFor={`${base}-champ`} className="text-[13px] font-medium text-white/80">{label}</label>

      <div className="relative">
        <input
          id={`${base}-champ`}
          role="combobox"
          aria-expanded={ouvert}
          aria-controls={`${base}-liste`}
          aria-autocomplete="list"
          aria-activedescendant={ouvert && resultats[i] ? `${base}-o-${resultats[i].valeur}` : undefined}
          value={ouvert ? q : (choisie?.libelle ?? '')}
          placeholder={choisie ? choisie.libelle : placeholder}
          onFocus={() => setOuvert(true)}
          onChange={(e) => { setQ(e.target.value); setOuvert(true); }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setOuvert(true); setI((n) => Math.min(n + 1, resultats.length - 1)); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setI((n) => Math.max(n - 1, 0)); }
            if (e.key === 'Home') { e.preventDefault(); setI(0); }
            if (e.key === 'End') { e.preventDefault(); setI(resultats.length - 1); }
            if (e.key === 'Enter' && ouvert && resultats[i]) { e.preventDefault(); valider(resultats[i].valeur); }
            if (e.key === 'Escape') { setOuvert(false); setQ(''); }
          }}
          className="w-full rounded-lg border border-white/12 bg-white/5 py-2 pl-3 pr-9 text-sm text-white placeholder:text-white/30 focus:border-violet-400/60 focus:outline-none"
        />
        <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-white/40" />
      </div>

      {ouvert && (
        <ul
          id={`${base}-liste`}
          ref={liste}
          role="listbox"
          aria-label={label}
          className="absolute left-0 right-0 top-full z-30 mt-1 max-h-60 overflow-y-auto rounded-lg border border-white/12 bg-[#0d0e17] p-1 shadow-2xl"
        >
          {resultats.length === 0 && <li className="px-3 py-2 text-[13px] text-white/40">{vide}</li>}
          {resultats.map((o, n) => (
            <li
              key={o.valeur}
              id={`${base}-o-${o.valeur}`}
              role="option"
              aria-selected={o.valeur === valeur}
              data-actif={n === i}
              onMouseEnter={() => setI(n)}
              onMouseDown={(e) => { e.preventDefault(); valider(o.valeur); }}
              className={cn(
                'flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-1.5 text-[13.5px]',
                n === i ? 'bg-white/10 text-white' : 'text-white/70',
              )}
            >
              <Check className={cn('size-3.5 shrink-0', o.valeur === valeur ? 'text-violet-300' : 'opacity-0')} />
              <span className="min-w-0 flex-1 truncate">{o.libelle}</span>
              {o.detail && <span className="shrink-0 text-[11.5px] text-white/35">{o.detail}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
