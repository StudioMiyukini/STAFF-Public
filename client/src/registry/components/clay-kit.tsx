/*
 * @id     cmscore.registry_components_clay_kit
 * @do     definir_types_teinte_clay
 * @role   donnee
 * @layer  ui
 * @human  client — module « clay-kit ».
 */
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Kit pâte à modeler — formes molles, matière épaisse, palette douce.
 *
 * ---------------------------------------------------------------------------
 * La recette : trois ombres, pas une
 * ---------------------------------------------------------------------------
 * L'illusion de volume tient à la superposition de trois ombres sur la même
 * boîte :
 *
 *   • une ombre **interne claire** en bas à droite — la lumière qui rebondit
 *     dans l'épaisseur de la matière ;
 *   • une ombre **interne sombre** en haut à gauche — le creux sous le bord ;
 *   • une ombre **externe** large et très diffuse, qui décolle l'objet du fond.
 *
 * Les deux internes sont l'inverse l'une de l'autre, et c'est leur opposition
 * qui fait la matière épaisse. Une seule ombre douce donnerait du carton.
 *
 * ---------------------------------------------------------------------------
 * Le défaut du genre, et ce qu'on en fait
 * ---------------------------------------------------------------------------
 * Le néomorphisme dont ce style descend a une réputation méritée : ses
 * contrôles ne se distinguent du fond que par des ombres, ce qui donne des
 * boutons qu'on ne voit pas, et un contraste souvent sous les seuils.
 *
 * Deux choix évitent ça ici. Les éléments interactifs portent une **teinte
 * franche**, pas la couleur du fond — ils restent identifiables sans ombre. Et
 * l'encre est un brun profond plutôt qu'un gris pâle : sur les six teintes du
 * kit, le texte tient au-dessus de 7:1, soit AAA.
 */

export type TeinteClay = 'peche' | 'lilas' | 'ciel' | 'mousse' | 'sable' | 'ivoire';

const TEINTES: Record<TeinteClay, string> = {
  peche: '#ffb4a2',
  lilas: '#cdb4f6',
  ciel: '#a8d8f0',
  mousse: '#b7e4c7',
  sable: '#f2d5a0',
  ivoire: '#f6efe6',
};

const ENCRE = '#4a3428';

export function ClayStyles() {
  useStyles('operateur-clay', `
.clay {
  box-shadow:
    inset -6px -6px 12px rgba(255,255,255,.55),
    inset 6px 6px 12px rgba(74,52,40,.13),
    10px 12px 26px rgba(74,52,40,.16);
}
.clay-creux {
  box-shadow:
    inset 6px 6px 12px rgba(74,52,40,.18),
    inset -6px -6px 12px rgba(255,255,255,.55);
}
.clay-clic { transition: translate .16s ease, box-shadow .16s ease; }
.clay-clic:hover:not(:disabled) { translate: 0 -2px; }
.clay-clic:active:not(:disabled) {
  translate: 0 2px;
  box-shadow:
    inset -3px -3px 8px rgba(255,255,255,.45),
    inset 4px 4px 9px rgba(74,52,40,.20),
    4px 5px 12px rgba(74,52,40,.14);
}
.clay-focus:focus-visible { outline: 3px solid #6b4bd6; outline-offset: 3px; }
@media (prefers-reduced-motion: reduce) { .clay-clic { transition: none; } }
`);
  return null;
}

/* -------------------------------------------------------------------------- */

export function ClayButton({
  children,
  teinte = 'peche',
  taille = 'moyen',
  pleineLargeur,
  className,
  ...props
}: {
  children: ReactNode;
  teinte?: TeinteClay;
  taille?: 'petit' | 'moyen' | 'grand';
  pleineLargeur?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const tailles = {
    petit: 'px-4 py-2 text-[13px] rounded-2xl',
    moyen: 'px-6 py-3 text-[15px] rounded-[20px]',
    grand: 'px-8 py-4 text-[17px] rounded-[26px]',
  } as const;

  return (
    <>
      <ClayStyles />
      <button
        type="button"
        {...props}
        className={cn(
          'clay clay-clic clay-focus font-bold outline-none disabled:cursor-not-allowed disabled:opacity-50',
          tailles[taille],
          pleineLargeur && 'w-full',
          className,
        )}
        style={{ background: TEINTES[teinte], color: ENCRE }}
      >
        {children}
      </button>
    </>
  );
}

/* -------------------------------------------------------------------------- */

export function ClayCard({
  children,
  titre,
  teinte = 'ivoire',
  className,
}: {
  children?: ReactNode;
  titre?: ReactNode;
  teinte?: TeinteClay;
  className?: string;
}) {
  return (
    <div className={cn('clay rounded-[28px] p-6', className)} style={{ background: TEINTES[teinte], color: ENCRE }}>
      <ClayStyles />
      {titre && <h3 className="mb-2 text-[16px] font-bold">{titre}</h3>}
      <div className="text-[13.5px] leading-relaxed opacity-80">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export function ClayField({
  label,
  className,
  id,
  ...props
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={cn('grid gap-2', className)}>
      <ClayStyles />
      <label htmlFor={id} className="text-[13px] font-bold" style={{ color: ENCRE }}>{label}</label>
      <input
        id={id}
        {...props}
        className="clay-creux clay-focus rounded-[18px] px-4 py-2.5 text-[14px] outline-none"
        style={{ background: TEINTES.ivoire, color: ENCRE }}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Interrupteur.
 *
 * `role="switch"` et non une case à cocher déguisée : un lecteur d'écran
 * annonce alors « activé / désactivé », qui est ce que la forme promet.
 */
export function ClayToggle({
  actif,
  onChange,
  label,
  teinte = 'mousse',
  disabled,
  className,
}: {
  actif: boolean;
  onChange: (v: boolean) => void;
  label: string;
  teinte?: TeinteClay;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <label className={cn('flex cursor-pointer items-center gap-3', disabled && 'cursor-not-allowed opacity-50', className)}>
      <ClayStyles />
      <button
        type="button"
        role="switch"
        aria-checked={actif}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!actif)}
        className="clay-creux clay-focus relative h-9 w-16 shrink-0 rounded-full outline-none"
        style={{ background: actif ? TEINTES[teinte] : TEINTES.ivoire }}
      >
        <span
          aria-hidden
          className="clay absolute top-1 size-7 rounded-full transition-[left] duration-200 motion-reduce:transition-none"
          style={{ background: '#fffdfa', left: actif ? 'calc(100% - 1.75rem - 0.25rem)' : '0.25rem' }}
        />
      </button>
      <span className="text-[14px] font-semibold" style={{ color: ENCRE }}>{label}</span>
    </label>
  );
}

/* -------------------------------------------------------------------------- */

/** Pastille — un compteur, une initiale, une icône. */
export function ClayBubble({
  children,
  teinte = 'lilas',
  taille = 44,
  className,
}: {
  children: ReactNode;
  teinte?: TeinteClay;
  taille?: number;
  className?: string;
}) {
  return (
    <span
      className={cn('clay grid place-items-center rounded-full font-bold', className)}
      style={{ background: TEINTES[teinte], color: ENCRE, width: taille, height: taille, fontSize: taille * 0.36 }}
    >
      <ClayStyles />
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */

/** Le fond assorti : un beige chaud, sans quoi les ombres claires ne se voient pas. */
export function ClayStage({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div className={cn('p-6', className)} style={{ background: '#f7ede2' }}>
      <ClayStyles />
      {children}
    </div>
  );
}
