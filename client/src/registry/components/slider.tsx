/*
 * @id     cmscore.registry_components_slider
 * @do     slider
 * @role   donnee
 * @layer  ui
 * @human  client — module « slider ».
 */
import { useId } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Curseur.
 *
 * Bâti sur `<input type="range">`, et c'est délibéré : le natif apporte les
 * flèches, Origine/Fin, Page haut/bas, le glissement au doigt et l'annonce
 * correcte par les lecteurs d'écran. Une version en `div` avec des gestionnaires
 * de pointeur doit tout recoder et en oublie toujours une partie.
 *
 * Le seul obstacle est l'habillage : la piste et le pointeur se stylent par des
 * pseudo-éléments **différents selon les moteurs**, et une règle groupée est
 * invalidée en entier si l'un des sélecteurs est inconnu. Ils sont donc écrits
 * séparément — c'est laid, c'est la seule façon fiable.
 *
 * Le remplissage passe par un dégradé calculé sur la valeur : pas de second
 * élément à synchroniser, donc rien qui puisse se désaccorder.
 */

export function Slider({
  label,
  valeur,
  onChange,
  min = 0,
  max = 100,
  pas = 1,
  suffixe = '',
  format,
  reperes,
  disabled,
  className,
}: {
  label: string;
  valeur: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  pas?: number;
  suffixe?: string;
  /** Mise en forme de la valeur affichée. Le natif garde la valeur brute. */
  format?: (v: number) => string;
  /** Graduations sous la piste. Purement visuelles. */
  reperes?: number[];
  disabled?: boolean;
  className?: string;
}) {
  const id = useId();
  const ratio = max === min ? 0 : (valeur - min) / (max - min);

  return (
    <div className={cn('grid gap-2', disabled && 'opacity-45', className)}>
      <SliderStyles />
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="text-[13px] font-medium text-white/80">{label}</label>
        <output htmlFor={id} className="font-mono text-[13px] tabular-nums text-white">
          {format ? format(valeur) : valeur}{suffixe}
        </output>
      </div>

      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={pas}
        value={valeur}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        className="st-curseur"
        style={{
          background: `linear-gradient(90deg, var(--st-accent, #8b5cf6) 0%, var(--st-accent, #8b5cf6) ${ratio * 100}%, rgba(255,255,255,.14) ${ratio * 100}%, rgba(255,255,255,.14) 100%)`,
        }}
      />

      {reperes && reperes.length > 0 && (
        <div aria-hidden className="relative h-4">
          {reperes.map((r) => (
            <span
              key={r}
              className="absolute top-0 -translate-x-1/2 text-[11px] tabular-nums text-white/35"
              style={{ left: `${((r - min) / (max - min)) * 100}%` }}
            >
              {r}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Les pseudo-éléments de piste et de pointeur.
 *
 * Une seule règle groupant `::-webkit-slider-thumb` et `::-moz-range-thumb`
 * serait rejetée en bloc par les deux moteurs — chacun ignore le sélecteur de
 * l'autre et jette la déclaration entière. D'où la répétition.
 */
export function SliderStyles() {
  useStyles('operateur-curseur', `
.st-curseur {
  -webkit-appearance: none; appearance: none;
  width: 100%; height: 6px; border-radius: 9999px; cursor: pointer;
}
.st-curseur:disabled { cursor: not-allowed; }
.st-curseur:focus-visible { outline: 2px solid var(--st-accent-clair, #a78bfa); outline-offset: 4px; }

.st-curseur::-webkit-slider-thumb {
  -webkit-appearance: none; appearance: none;
  width: 18px; height: 18px; border-radius: 9999px;
  background: #fff; border: 2px solid var(--st-accent, #8b5cf6);
  box-shadow: 0 1px 6px rgba(0,0,0,.45);
}
.st-curseur::-moz-range-thumb {
  width: 18px; height: 18px; border-radius: 9999px;
  background: #fff; border: 2px solid var(--st-accent, #8b5cf6);
  box-shadow: 0 1px 6px rgba(0,0,0,.45);
}
/* Firefox peint sa propre piste par-dessus le degrade : on l'efface. */
.st-curseur::-moz-range-track { background: transparent; }
`);
  return null;
}
