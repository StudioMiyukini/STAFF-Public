/*
 * @id     cmscore.registry_components_hud_kit
 * @do     definir_types_teinte_hud
 * @role   donnee
 * @layer  ui
 * @human  client — module « hud-kit ».
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Kit HUD d'action — jauges en biais, compteur d'enchaînement, recharges.
 *
 * ---------------------------------------------------------------------------
 * Les deux recettes
 * ---------------------------------------------------------------------------
 *   • **la jauge en biais** — le remplissage est un enfant en `width: N%`, et
 *     c'est le PARENT qui porte le `clip-path`. Incliner le remplissage
 *     lui-même ferait varier sa pente avec sa longueur ; en découpant le
 *     conteneur, le biseau reste identique à 3 % comme à 97 % ;
 *   • **l'anneau de recharge** — un `conic-gradient` dont l'angle porte la
 *     valeur, découpé en couronne par un masque radial. Une seule boîte, aucun
 *     SVG, aucun trait à calculer.
 *
 * ---------------------------------------------------------------------------
 * Ce qu'un HUD doit dire à voix haute, et ce qu'il ne doit pas
 * ---------------------------------------------------------------------------
 * Ces affichages changent en continu. Tout annoncer noierait n'importe quel
 * lecteur d'écran sous un flot de chiffres.
 *
 * Le parti pris ici : les jauges et les recharges sont des `progressbar` avec
 * leur valeur — donc interrogeables à la demande — mais **rien n'est poli**.
 * Aucune zone `aria-live`, aucune annonce automatique. Le compteur
 * d'enchaînement, lui, porte son libellé sur la valeur entière et non sur le
 * chiffre qui défile.
 */

export type TeinteHud = 'citron' | 'cyan' | 'magenta' | 'orange' | 'menthe';

const TEINTES: Record<TeinteHud, string> = {
  citron: '#f5e14c',
  cyan: '#35e0ff',
  magenta: '#ff3d7f',
  orange: '#ff6b1f',
  menthe: '#5cffb1',
};

const NOIR = '#111114';

export function HudStyles() {
  useStyles('operateur-hud', `
.hud {
  font-family: var(--hud-police, "Archivo", "Helvetica Neue", Arial, system-ui, sans-serif);
  color: #f0eee6;
}
.hud-etiquette {
  text-transform: uppercase; letter-spacing: .16em; font-weight: 800; font-size: 10.5px;
}
/* Le biseau est porte par le CONTENEUR : la pente ne depend donc pas de la
   longueur du remplissage. */
.hud-jauge {
  clip-path: polygon(0 0, 100% 0, calc(100% - 9px) 100%, 9px 100%);
  background: rgba(255,255,255,.10);
}
.hud-jauge-plein { height: 100%; transition: width .22s ease; }

/* Les segments : des coupures posees PAR-DESSUS le remplissage, donc l'echelle
   reste lisible quel que soit le niveau. */
.hud-jauge-segments {
  position: absolute; inset: 0; pointer-events: none;
  background: repeating-linear-gradient(90deg, transparent 0 calc(10% - 2px), ${NOIR} calc(10% - 2px) 10%);
}

.hud-anneau {
  border-radius: 9999px;
  -webkit-mask: radial-gradient(closest-side, transparent calc(100% - var(--hud-trait)), #000 calc(100% - var(--hud-trait)));
  mask: radial-gradient(closest-side, transparent calc(100% - var(--hud-trait)), #000 calc(100% - var(--hud-trait)));
  transition: background .22s ease;
}

.hud-combo { font-style: italic; font-weight: 900; line-height: .84; }

.hud-touche {
  display: inline-grid; place-items: center;
  min-width: 1.9em; padding: .16em .35em;
  border: 2px solid ${NOIR};
  border-radius: 5px;
  background: #f0eee6; color: ${NOIR};
  box-shadow: 0 3px 0 ${NOIR};
  font-weight: 800; font-size: 12px;
}

@media (prefers-reduced-motion: reduce) {
  .hud-jauge-plein, .hud-anneau { transition: none; }
}
`);
  return null;
}

/* -------------------------------------------------------------------------- */

export function HudGauge({
  valeur,
  max = 100,
  libelle,
  teinte = 'citron',
  segments = true,
  hauteur = 14,
  className,
}: {
  valeur: number;
  max?: number;
  libelle: string;
  teinte?: TeinteHud;
  segments?: boolean;
  hauteur?: number;
  className?: string;
}) {
  const ratio = Math.min(1, Math.max(0, valeur / max));
  return (
    <div className={cn('hud', className)}>
      <HudStyles />
      <div className="mb-1 flex items-baseline justify-between gap-3">
        <span className="hud-etiquette opacity-70">{libelle}</span>
        <span className="text-[12px] font-bold tabular-nums">
          {Math.round(valeur)}<span className="opacity-40"> / {max}</span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={Math.round(valeur)}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={libelle}
        className="hud-jauge relative"
        style={{ height: hauteur }}
      >
        <div
          className="hud-jauge-plein"
          style={{ width: `${ratio * 100}%`, background: `linear-gradient(90deg, color-mix(in srgb, ${TEINTES[teinte]} 65%, #000), ${TEINTES[teinte]})` }}
        />
        {segments && <span aria-hidden className="hud-jauge-segments" />}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Anneau de recharge.
 *
 * Un `conic-gradient` dur — une seule transition, pas de dégradé — masqué en
 * couronne. La valeur est dans l'angle, donc rien à recalculer côté script.
 */
export function HudCooldown({
  valeur,
  max = 100,
  libelle,
  taille = 56,
  trait = 6,
  teinte = 'cyan',
  children,
  className,
}: {
  valeur: number;
  max?: number;
  libelle: string;
  taille?: number;
  trait?: number;
  teinte?: TeinteHud;
  children?: ReactNode;
  className?: string;
}) {
  const ratio = Math.min(1, Math.max(0, valeur / max));
  const pret = ratio >= 1;
  const c = TEINTES[teinte];

  return (
    <div className={cn('hud relative grid place-items-center', className)} style={{ width: taille, height: taille }}>
      <HudStyles />
      <span
        role="progressbar"
        aria-valuenow={Math.round(valeur)}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-label={pret ? `${libelle} : prêt` : `${libelle} : recharge ${Math.round(ratio * 100)} %`}
        className="hud-anneau absolute inset-0"
        style={{
          ['--hud-trait' as string]: `${trait}px`,
          background: `conic-gradient(${c} 0turn ${ratio}turn, rgba(255,255,255,.12) ${ratio}turn 1turn)`,
          boxShadow: pret ? `0 0 ${taille * 0.24}px color-mix(in srgb, ${c} 55%, transparent)` : undefined,
        }}
      />
      <span className="relative grid place-items-center text-center">
        {children ?? (
          <span className="text-[12px] font-bold tabular-nums" style={{ color: pret ? c : '#9c9cae' }}>
            {pret ? 'prêt' : `${Math.round(ratio * 100)}%`}
          </span>
        )}
      </span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Compteur d'enchaînement.
 *
 * Le libellé accessible porte la valeur entière — « 47 coups » — et non le
 * chiffre seul. Un `aria-live` serait ici une faute : le compteur change
 * plusieurs fois par seconde, et l'annoncer couvrirait tout le reste.
 */
export function HudCombo({
  valeur,
  libelle = 'coups',
  teinte = 'citron',
  taille = 64,
  className,
}: {
  valeur: number;
  libelle?: string;
  teinte?: TeinteHud;
  taille?: number;
  className?: string;
}) {
  const c = TEINTES[teinte];
  return (
    <div
      role="status"
      aria-label={`${valeur} ${libelle}`}
      className={cn('hud flex items-end gap-2', className)}
    >
      <HudStyles />
      <span
        aria-hidden
        className="hud-combo tabular-nums"
        style={{ fontSize: taille, color: c, WebkitTextStroke: `3px ${NOIR}`, paintOrder: 'stroke fill' }}
      >
        {valeur}
      </span>
      <span aria-hidden className="hud-etiquette pb-2 opacity-75">{libelle}</span>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** Touche d'invite — « appuyez sur E ». Un vrai `<kbd>`. */
export function HudKey({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <>
      <HudStyles />
      <kbd className={cn('hud hud-touche', className)}>{children}</kbd>
    </>
  );
}

/* -------------------------------------------------------------------------- */

/** Rangée d'aptitudes : plusieurs recharges avec leur touche. */
export function HudSkillBar({
  aptitudes,
  className,
}: {
  aptitudes: { cle: string; libelle: string; touche: string; valeur: number; teinte?: TeinteHud }[];
  className?: string;
}) {
  return (
    <ul className={cn('hud flex flex-wrap items-start gap-4', className)}>
      <HudStyles />
      {aptitudes.map((a) => (
        <li key={a.cle} className="flex flex-col items-center gap-1.5">
          <HudCooldown valeur={a.valeur} libelle={a.libelle} teinte={a.teinte ?? 'cyan'} />
          <HudKey>{a.touche}</HudKey>
          <span className="hud-etiquette max-w-[5.5rem] text-center opacity-60">{a.libelle}</span>
        </li>
      ))}
    </ul>
  );
}
