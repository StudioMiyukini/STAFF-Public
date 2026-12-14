import type { ComponentType, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * L'outillage commun aux démos.
 *
 * Une vignette de catalogue montre à quoi un composant ressemble. Elle ne dit
 * pas comment il se comporte : ce qui se passe au clavier, ce que donnent les
 * variantes, ce qui arrive quand la donnée manque. C'est le rôle de la démo, et
 * la raison pour laquelle chacune est *pilotable* plutôt que figée.
 *
 * D'où ces quelques primitives : un cadre, une barre de réglages, un choix
 * segmenté et un curseur. Elles ne font pas partie du registre — personne ne les
 * installe — mais elles doivent rester accessibles quand même : un site qui
 * documente des composants accessibles avec une interface qui ne l'est pas se
 * disqualifie tout seul.
 */

export interface Demo {
  /** Ce que la démo montre en plus de la vignette. Une phrase. */
  propos: string;
  /** La démo elle-même. Un composant, pour qu'elle ait le droit d'avoir un état. */
  Rendu: ComponentType;
  /** L'usage minimal, tel qu'on l'écrirait dans un vrai projet. */
  code: string;
}

/** Sucre : garde l'inférence de type sans avoir à annoter chaque entrée. */
/*
 * @id     cmscore.demoAtelier
 * @do     outiller_demos
 * @role   ui
 * @layer  ui
 * @human  Atelier des démos : le type Demo et les briques d'interface partagées (surface, barre, boutons, curseurs) qui composent les démos.
 */
/*
 * @id     cmscore.demoAtelier.d
 * @do     typer_demo
 * @role   ui
 * @layer  ui
 * @human  Petit helper d'identité qui type une définition de démo.
 */
export const d = (x: Demo): Demo => x;

/** Cadre d'exposition. Fond neutre, pour ne pas mentir sur les contrastes. */
/*
 * @id     cmscore.demoAtelier.Surface
 * @do     encadrer_surface_demo
 * @role   ui
 * @layer  ui
 * @human  Surface : le cadre de fond sur lequel une démo est présentée.
 */
export function Surface({
  children,
  className,
  sansPadding,
}: {
  children: ReactNode;
  className?: string;
  sansPadding?: boolean;
}) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-2xl border border-white/10 bg-[#07080f]',
        sansPadding ? '' : 'p-6',
        className,
      )}
    >
      {children}
    </div>
  );
}

/** Rangée de réglages, au-dessus ou en dessous de la surface. */
/*
 * @id     cmscore.demoAtelier.Barre
 * @do     aligner_controles_demo
 * @role   ui
 * @layer  ui
 * @human  Barre : rangée de contrôles au-dessus d'une démo.
 */
export function Barre({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end gap-x-5 gap-y-3 rounded-xl border border-white/10 bg-white/[0.03] px-4 py-3">
      {children}
    </div>
  );
}

/*
 * @id     cmscore.demoAtelier.BoutonDemo
 * @do     bouton_demo
 * @role   ui
 * @layer  ui
 * @human  Bouton de démo : bouton stylé pour déclencher une action dans une démo.
 */
export function BoutonDemo({
  children,
  onClick,
  ton = 'neutre',
  className,
  ...props
}: {
  children: ReactNode;
  ton?: 'neutre' | 'accent' | 'danger';
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const tons = {
    neutre: 'border-white/15 bg-white/5 text-white/80 hover:bg-white/10',
    accent: 'border-violet-400/40 bg-violet-500/20 text-white hover:bg-violet-500/30',
    danger: 'border-red-400/30 bg-red-500/15 text-red-100 hover:bg-red-500/25',
  } as const;
  return (
    <button
      type="button"
      onClick={onClick}
      {...props}
      className={cn(
        'rounded-lg border px-3 py-1.5 text-[13px] transition-colors',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400',
        'disabled:cursor-not-allowed disabled:opacity-40',
        tons[ton],
        className,
      )}
    >
      {children}
    </button>
  );
}

/**
 * Choix segmenté.
 *
 * Un vrai groupe de radios sous le capot : c'est ce qui donne les flèches
 * directionnelles et l'annonce « 2 sur 4 » sans une ligne de JavaScript. Une
 * rangée de `<button>` aurait la même allure et aucune de ces propriétés.
 */
/*
 * @id     cmscore.demoAtelier.Segmente
 * @do     segmente_demo
 * @role   ui
 * @layer  ui
 * @human  Contrôle segmenté de démo : choix d'une option pour paramétrer un exemple.
 */
export function Segmente<T extends string>({
  libelle,
  valeur,
  options,
  onChange,
}: {
  libelle: string;
  valeur: T;
  options: readonly { valeur: T; texte?: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-[11.5px] uppercase tracking-wide text-white/40">{libelle}</legend>
      <div className="flex flex-wrap gap-1 rounded-lg border border-white/10 bg-black/30 p-1">
        {options.map((o) => (
          <label
            key={o.valeur}
            className={cn(
              'cursor-pointer rounded-md px-2.5 py-1 text-[12.5px] transition-colors',
              'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-violet-400',
              valeur === o.valeur ? 'bg-white/12 text-white' : 'text-white/50 hover:text-white/80',
            )}
          >
            <input
              type="radio"
              name={libelle}
              value={o.valeur}
              checked={valeur === o.valeur}
              onChange={() => onChange(o.valeur)}
              className="sr-only"
            />
            {o.texte ?? o.valeur}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/*
 * @id     cmscore.demoAtelier.Curseur
 * @do     curseur_demo
 * @role   ui
 * @layer  ui
 * @human  Curseur de démo : règle une valeur numérique d'un exemple.
 */
export function Curseur({
  libelle,
  valeur,
  min,
  max,
  pas = 1,
  suffixe = '',
  onChange,
}: {
  libelle: string;
  valeur: number;
  min: number;
  max: number;
  pas?: number;
  suffixe?: string;
  onChange: (v: number) => void;
}) {
  return (
    <label className="min-w-0">
      <span className="mb-1.5 block text-[11.5px] uppercase tracking-wide text-white/40">
        {libelle} <span className="font-mono text-white/70">{valeur}{suffixe}</span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={pas}
        value={valeur}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-40 cursor-pointer appearance-none rounded-full bg-white/15 accent-violet-400"
      />
    </label>
  );
}

/** Case à cocher de réglage — pour les booléens, où un segmenté serait lourd. */
/*
 * @id     cmscore.demoAtelier.Case
 * @do     case_demo
 * @role   ui
 * @layer  ui
 * @human  Case à cocher de démo : bascule un paramètre booléen d'un exemple.
 */
export function Case({
  libelle,
  actif,
  onChange,
}: {
  libelle: string;
  actif: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-[13px] text-white/70">
      <input
        type="checkbox"
        checked={actif}
        onChange={(e) => onChange(e.target.checked)}
        className="size-4 accent-violet-400"
      />
      {libelle}
    </label>
  );
}

/** Remarque sous une démo : ce qu'il faut essayer, ou le piège évité. */
/*
 * @id     cmscore.demoAtelier.Note
 * @do     note_demo
 * @role   ui
 * @layer  ui
 * @human  Note : encart explicatif accompagnant une démo.
 */
export function Note({ children }: { children: ReactNode }) {
  return (
    <p className="text-[12.5px] leading-relaxed text-white/45">
      <span className="text-white/30">— </span>
      {children}
    </p>
  );
}

/** Pile verticale : la mise en page par défaut d'une démo. */
/*
 * @id     cmscore.demoAtelier.Pile
 * @do     empiler_demo
 * @role   ui
 * @layer  ui
 * @human  Pile : empile verticalement plusieurs éléments d'une démo.
 */
export function Pile({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-col gap-4', className)}>{children}</div>;
}
