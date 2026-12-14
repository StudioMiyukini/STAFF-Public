/*
 * @id     cmscore.registry_components_date_picker
 * @do     date_picker
 * @role   donnee
 * @layer  ui
 * @human  client — module « date-picker ».
 */
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Calendrier.
 *
 * Deux choses qu'une grille de dates rate presque toujours.
 *
 * **La semaine ne commence pas partout le dimanche.** Ici elle commence le
 * lundi, comme en France ; `debutSemaine` permet de changer. Une grille câblée
 * sur le dimanche décale tout d'un jour pour la moitié du monde.
 *
 * **Le clavier doit marcher.** Un tableau de boutons où l'on tabule case par
 * case demande trente tabulations pour traverser un mois. Le motif attendu est
 * un tabindex glissant — une seule case atteignable, les flèches déplacent la
 * sélection, et elles franchissent les bords de mois.
 *
 * Les dates sont manipulées en local et comparées sur `année-mois-jour`, jamais
 * sur l'horodatage : deux dates du même jour à des heures différentes sont le
 * même jour, et un `getTime()` dirait le contraire.
 */

const JOURS = ['lun', 'mar', 'mer', 'jeu', 'ven', 'sam', 'dim'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];

const cle = (d: Date) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
const memeJour = (a: Date | undefined, b: Date) => !!a && cle(a) === cle(b);

export function DatePicker({
  valeur,
  onChange,
  min,
  max,
  debutSemaine = 1,
  className,
}: {
  valeur?: Date;
  onChange: (d: Date) => void;
  min?: Date;
  max?: Date;
  /** 1 = lundi (défaut), 0 = dimanche. */
  debutSemaine?: 0 | 1;
  className?: string;
}) {
  const [curseur, setCurseur] = useState(() => valeur ?? new Date());
  const [focalisee, setFocalisee] = useState(() => valeur ?? new Date());

  const cases = useMemo(() => {
    const premier = new Date(curseur.getFullYear(), curseur.getMonth(), 1);
    const decalage = (premier.getDay() - debutSemaine + 7) % 7;
    const depart = new Date(premier);
    depart.setDate(1 - decalage);
    return Array.from({ length: 42 }, (_, i) => {
      const d = new Date(depart);
      d.setDate(depart.getDate() + i);
      return d;
    });
  }, [curseur, debutSemaine]);

  const hors = (d: Date) => (min && d < min) || (max && d > max);
  const etiquettes = debutSemaine === 1 ? JOURS : [JOURS[6]!, ...JOURS.slice(0, 6)];

  const deplacer = (jours: number) => {
    const d = new Date(focalisee);
    d.setDate(d.getDate() + jours);
    setFocalisee(d);
    if (d.getMonth() !== curseur.getMonth()) setCurseur(d);
  };

  return (
    <div className={cn('w-[19rem] rounded-xl border border-white/12 bg-[#0d0e17] p-3', className)}>
      <div className="mb-2 flex items-center justify-between">
        <button
          type="button"
          aria-label="Mois précédent"
          onClick={() => setCurseur(new Date(curseur.getFullYear(), curseur.getMonth() - 1, 1))}
          className="grid size-8 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
        >
          <ChevronLeft className="size-4" />
        </button>
        <p aria-live="polite" className="text-[13.5px] font-medium text-white">
          {MOIS[curseur.getMonth()]} {curseur.getFullYear()}
        </p>
        <button
          type="button"
          aria-label="Mois suivant"
          onClick={() => setCurseur(new Date(curseur.getFullYear(), curseur.getMonth() + 1, 1))}
          className="grid size-8 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
        >
          <ChevronRight className="size-4" />
        </button>
      </div>

      <div aria-hidden className="mb-1 grid grid-cols-7 gap-0.5 text-center text-[11px] uppercase tracking-wide text-white/35">
        {etiquettes.map((j) => <span key={j}>{j}</span>)}
      </div>

      <div
        role="grid"
        aria-label="Calendrier"
        className="grid grid-cols-7 gap-0.5"
        onKeyDown={(e) => {
          const pas = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
          if (pas) { e.preventDefault(); deplacer(pas); }
          if (e.key === 'PageUp') { e.preventDefault(); deplacer(-28); }
          if (e.key === 'PageDown') { e.preventDefault(); deplacer(28); }
        }}
      >
        {cases.map((d) => {
          const dehors = d.getMonth() !== curseur.getMonth();
          const choisi = memeJour(valeur, d);
          const aujourdhui = memeJour(new Date(), d);
          const desactive = hors(d);
          return (
            <button
              key={cle(d)}
              type="button"
              role="gridcell"
              // Tabindex glissant : une seule case atteignable a la tabulation.
              tabIndex={memeJour(focalisee, d) ? 0 : -1}
              aria-selected={choisi}
              aria-current={aujourdhui ? 'date' : undefined}
              disabled={desactive}
              onFocus={() => setFocalisee(d)}
              onClick={() => { onChange(d); setFocalisee(d); }}
              className={cn(
                'grid h-9 place-items-center rounded-lg text-[13px] transition-colors',
                'focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400',
                desactive && 'cursor-not-allowed opacity-25',
                !desactive && !choisi && 'hover:bg-white/10',
                dehors ? 'text-white/25' : 'text-white/75',
                choisi && 'bg-violet-500 font-semibold text-white hover:bg-violet-500',
                aujourdhui && !choisi && 'ring-1 ring-inset ring-white/30',
              )}
            >
              <span className="sr-only">{d.getDate()} {MOIS[d.getMonth()]} {d.getFullYear()}</span>
              <span aria-hidden>{d.getDate()}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
