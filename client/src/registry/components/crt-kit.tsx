/*
 * @id     cmscore.registry_components_crt_kit
 * @do     definir_types_teinte_crt
 * @role   donnee
 * @layer  ui
 * @human  client — module « crt-kit ».
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Kit terminal cathodique — phosphore vert, lignes de balayage, halo.
 *
 * ---------------------------------------------------------------------------
 * Ce qui fait le tube, en trois effets
 * ---------------------------------------------------------------------------
 *   • le **halo du phosphore** : deux `text-shadow` de la couleur du texte, un
 *     serré et un large. Le phosphore ne s'éteint pas net, il déborde ;
 *   • les **lignes de balayage** : un `repeating-linear-gradient` de 3 px, pas
 *     une image. Elles doivent rester très discrètes — au-delà d'environ 12 %
 *     d'opacité elles cessent d'évoquer un écran et deviennent une grille qui
 *     rend le texte pénible ;
 *   • la **vignette** : un dégradé radial sombre aux angles, qui suffit à faire
 *     croire à une dalle bombée sans déformer quoi que ce soit.
 *
 * ---------------------------------------------------------------------------
 * Deux règles non négociables
 * ---------------------------------------------------------------------------
 * Le curseur clignote à 1 Hz. Les critères d'accessibilité visent les
 * clignotements **au-delà de 3 Hz**, qui présentent un risque de crise ; on
 * reste largement en dessous, et `prefers-reduced-motion` fige quand même le
 * curseur à l'état visible.
 *
 * Le décor est intégralement `aria-hidden`. Lignes, halo et vignette n'ont
 * aucun sens à voix haute, et le texte du terminal reste du texte : il se
 * sélectionne, se copie et se lit par une synthèse vocale.
 */

export type TeinteCrt = 'vert' | 'ambre' | 'glace';

const TEINTES: Record<TeinteCrt, { encre: string; fond: string }> = {
  vert: { encre: '#5dff9f', fond: '#04170c' },
  ambre: { encre: '#ffb454', fond: '#1a0f02' },
  glace: { encre: '#8ad7ff', fond: '#04121c' },
};

export function CrtStyles() {
  useStyles('operateur-crt', `
.crt {
  position: relative; overflow: hidden;
  background: var(--crt-fond); color: var(--crt-encre);
  font-family: ui-monospace, "Cascadia Mono", "DejaVu Sans Mono", monospace;
  text-shadow: 0 0 2px var(--crt-encre), 0 0 12px color-mix(in srgb, var(--crt-encre) 55%, transparent);
}
.crt-lignes {
  position: absolute; inset: 0; pointer-events: none;
  background: repeating-linear-gradient(180deg, rgba(0,0,0,.28) 0 1px, transparent 1px 3px);
}
.crt-vignette {
  position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(120% 120% at 50% 50%, transparent 55%, rgba(0,0,0,.65) 100%);
}
.crt-curseur {
  display: inline-block; width: .58em; height: 1.05em;
  vertical-align: text-bottom; background: var(--crt-encre);
  animation: crt-bat 1s steps(2, jump-none) infinite;
}
@keyframes crt-bat { 50% { opacity: 0; } }

.crt-bouton {
  border: 1px solid color-mix(in srgb, var(--crt-encre) 55%, transparent);
  background: color-mix(in srgb, var(--crt-encre) 10%, transparent);
  transition: background .15s ease;
}
.crt-bouton:hover:not(:disabled) { background: color-mix(in srgb, var(--crt-encre) 22%, transparent); }
.crt-bouton:focus-visible { outline: 2px solid var(--crt-encre); outline-offset: 2px; }

.crt-jauge-plein { background: var(--crt-encre); box-shadow: 0 0 8px var(--crt-encre); }

@media (prefers-reduced-motion: reduce) {
  .crt-curseur { animation: none; opacity: 1; }
  .crt-bouton { transition: none; }
}
`);
  return null;
}

/* -------------------------------------------------------------------------- */

export function CrtScreen({
  children,
  teinte = 'vert',
  titre,
  lignes = true,
  className,
}: {
  children?: ReactNode;
  teinte?: TeinteCrt;
  titre?: string;
  /** Les lignes de balayage. Désactivables : sur du texte long elles fatiguent. */
  lignes?: boolean;
  className?: string;
}) {
  const t = TEINTES[teinte];
  return (
    <div
      className={cn('crt rounded-xl p-4', className)}
      style={{ ['--crt-encre' as string]: t.encre, ['--crt-fond' as string]: t.fond }}
    >
      <CrtStyles />
      {titre && (
        <div
          className="mb-3 flex items-center gap-2 border-b pb-2 text-[11px] uppercase tracking-[0.2em]"
          style={{ borderColor: `color-mix(in srgb, ${t.encre} 30%, transparent)` }}
        >
          <span aria-hidden>▸</span>
          {titre}
        </div>
      )}
      <div className="relative text-[13px] leading-relaxed">{children}</div>
      {lignes && <span aria-hidden className="crt-lignes" />}
      <span aria-hidden className="crt-vignette" />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** Une ligne de terminal : invite, commande, et sortie facultative. */
export function CrtLine({
  invite = '$',
  children,
  sortie,
}: {
  invite?: string;
  children?: ReactNode;
  sortie?: ReactNode;
}) {
  return (
    <div className="mb-1">
      {/* Sans commande, pas de ligne d'invite : `<CrtLine sortie="…" />` sert à
          poser une ligne de sortie seule, et un paragraphe vide au-dessus
          ouvrirait un blanc dans le terminal. */}
      {children != null && (
        <p>
          <span aria-hidden className="opacity-60">{invite}&nbsp;</span>
          {children}
        </p>
      )}
      {sortie && <p className="opacity-75">{sortie}</p>}
    </div>
  );
}

/** L'invite en attente de frappe. Le curseur bat, le reste ne bouge pas. */
export function CrtPrompt({ invite = '$', texte }: { invite?: string; texte?: string }) {
  return (
    <p>
      <span aria-hidden className="opacity-60">{invite}&nbsp;</span>
      {texte}
      <span aria-hidden className="crt-curseur ml-0.5" />
    </p>
  );
}

/* -------------------------------------------------------------------------- */

export function CrtButton({
  children,
  className,
  ...props
}: { children: ReactNode } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <>
      <CrtStyles />
      <button
        type="button"
        {...props}
        className={cn(
          'crt-bouton rounded px-3 py-1.5 text-[12px] uppercase tracking-widest outline-none',
          'disabled:cursor-not-allowed disabled:opacity-40',
          className,
        )}
        style={{ fontFamily: 'ui-monospace, "Cascadia Mono", monospace' }}
      >
        [ {children} ]
      </button>
    </>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Jauge en blocs.
 *
 * Le remplissage est arrondi à l'entier de bloc, et le libellé porte le
 * pourcentage exact : compter des carrés est imprécis, mais un carré à moitié
 * peint le serait davantage.
 */
export function CrtBar({
  valeur,
  libelle,
  blocs = 20,
  className,
}: {
  valeur: number;
  libelle: string;
  blocs?: number;
  className?: string;
}) {
  const pleins = Math.round((Math.min(100, Math.max(0, valeur)) / 100) * blocs);
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <CrtStyles />
      <span className="text-[11px] uppercase tracking-widest opacity-70">{libelle}</span>
      <span
        role="progressbar"
        aria-valuenow={Math.round(valeur)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={libelle}
        className="flex flex-1 gap-[2px]"
      >
        {Array.from({ length: blocs }, (_, i) => (
          <span
            key={i}
            className={cn('h-3 flex-1', i < pleins ? 'crt-jauge-plein' : 'opacity-25')}
            style={i >= pleins ? { background: 'currentColor' } : undefined}
          />
        ))}
      </span>
      <span className="w-10 text-right text-[12px] tabular-nums">{Math.round(valeur)}%</span>
    </div>
  );
}
