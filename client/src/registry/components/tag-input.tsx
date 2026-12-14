/*
 * @id     cmscore.registry_components_tag_input
 * @do     tag_input
 * @role   donnee
 * @layer  ui
 * @human  client — module « tag-input ».
 */
import { useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Saisie d'étiquettes.
 *
 * Trois comportements qu'on attend sans y penser, et qu'une version naïve rate.
 *
 * **Retour arrière sur champ vide** retire la dernière étiquette. C'est le geste
 * réflexe de tout le monde ; sans lui, il faut viser une croix de dix pixels.
 *
 * **Le collage éclate sur les séparateurs.** Coller « rouge, vert, bleu » doit
 * donner trois étiquettes, pas une. C'est le cas d'usage le plus fréquent après
 * la frappe, et presque jamais implémenté.
 *
 * **Le retrait annonce ce qu'il retire.** Chaque croix porte « Retirer X » et
 * non « Retirer » — dix boutons identiques ne renseignent personne.
 *
 * La liste vit dans un `<ul>` : c'est une liste, et le dire évite au lecteur
 * d'écran d'annoncer dix fragments sans lien.
 */

export function TagInput({
  label,
  valeurs,
  onChange,
  placeholder = 'Ajouter…',
  max,
  separateurs = [',', ';', 'Enter', 'Tab'],
  aide,
  className,
}: {
  label: string;
  valeurs: string[];
  onChange: (v: string[]) => void;
  placeholder?: string;
  max?: number;
  /** Touches et caractères qui valident l'étiquette en cours. */
  separateurs?: string[];
  aide?: string;
  className?: string;
}) {
  const id = useId();
  const [brouillon, setBrouillon] = useState('');
  const champ = useRef<HTMLInputElement>(null);
  const plein = max != null && valeurs.length >= max;

  const ajouter = (brut: string) => {
    const propres = brut
      .split(/[,;\n]/)
      .map((s) => s.trim())
      .filter(Boolean)
      .filter((s) => !valeurs.includes(s));
    if (propres.length === 0) return;
    onChange(max ? [...valeurs, ...propres].slice(0, max) : [...valeurs, ...propres]);
  };

  const retirer = (v: string) => onChange(valeurs.filter((x) => x !== v));

  return (
    <div className={cn('grid gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-medium text-white/80">
        {label}
        {max != null && <span className="ml-2 text-[12px] text-white/35">{valeurs.length} / {max}</span>}
      </label>

      <div
        onClick={() => champ.current?.focus()}
        className="flex flex-wrap items-center gap-1.5 rounded-lg border border-white/12 bg-white/5 p-1.5 focus-within:border-violet-400/60"
      >
        <ul className="contents">
          {valeurs.map((v) => (
            <li key={v} className="flex items-center gap-1 rounded-md bg-violet-500/20 py-1 pl-2.5 pr-1 text-[12.5px] text-violet-100">
              {v}
              <button
                type="button"
                aria-label={`Retirer ${v}`}
                onClick={(e) => { e.stopPropagation(); retirer(v); }}
                className="grid size-4 place-items-center rounded text-violet-200/70 hover:bg-white/15 hover:text-white"
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
        </ul>

        <input
          id={id}
          ref={champ}
          value={brouillon}
          placeholder={plein ? undefined : placeholder}
          disabled={plein}
          aria-describedby={aide ? `${id}-aide` : undefined}
          onChange={(e) => {
            const v = e.target.value;
            // Un separateur tape : on valide sans attendre Entree.
            if (separateurs.some((s) => s.length === 1 && v.endsWith(s))) {
              ajouter(v.slice(0, -1));
              setBrouillon('');
              return;
            }
            setBrouillon(v);
          }}
          onKeyDown={(e) => {
            if (separateurs.includes(e.key) && brouillon.trim()) {
              e.preventDefault();
              ajouter(brouillon);
              setBrouillon('');
            }
            // Le geste reflexe : retour arriere sur champ vide.
            if (e.key === 'Backspace' && !brouillon && valeurs.length > 0) {
              retirer(valeurs[valeurs.length - 1]!);
            }
          }}
          onPaste={(e) => {
            const colle = e.clipboardData.getData('text');
            if (/[,;\n]/.test(colle)) { e.preventDefault(); ajouter(colle); }
          }}
          className="min-w-[8ch] flex-1 bg-transparent px-1.5 py-1 text-sm text-white placeholder:text-white/30 focus:outline-none disabled:cursor-not-allowed"
        />
      </div>

      {aide && <p id={`${id}-aide`} className="text-[12px] text-white/45">{aide}</p>}
    </div>
  );
}
