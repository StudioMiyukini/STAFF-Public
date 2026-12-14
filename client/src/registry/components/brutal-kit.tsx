/*
 * @id     cmscore.registry_components_brutal_kit
 * @do     definir_types_teinte_brutale
 * @role   donnee
 * @layer  ui
 * @human  client — module « brutal-kit ».
 */
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Kit néo-brutaliste — trait noir épais, ombre portée dure, aucun arrondi.
 *
 * ---------------------------------------------------------------------------
 * La recette, et pourquoi elle tient
 * ---------------------------------------------------------------------------
 * Une seule idée porte tout le style : **une ombre sans flou**. `box-shadow`
 * avec un rayon de flou nul produit un duplicata décalé de la forme, pas une
 * ombre — l'objet paraît découpé et posé, jamais éclairé. C'est ce qui sépare
 * le brutalisme du « plat avec une ombre douce ».
 *
 * Le clic enfonce l'élément **de la distance exacte de son ombre**, et l'ombre
 * disparaît au même instant. Les deux mouvements se compensent : la boîte
 * occupe toujours le même rectangle, donc rien ne bouge autour. C'est le
 * détail qui rend l'interaction crédible plutôt que sautillante.
 *
 * ---------------------------------------------------------------------------
 * Ce que le style donne gratuitement, et ce qu'il coûte
 * ---------------------------------------------------------------------------
 * Il donne le contraste : de l'encre quasi noire sur des aplats saturés passe
 * AAA sans effort, là où la plupart des thèmes « doux » peinent à tenir AA.
 *
 * Il coûte la subtilité du focus : un contour fin se noie dans un trait de 3 px.
 * D'où un anneau de focus décalé vers l'extérieur, dans une teinte qui n'existe
 * nulle part ailleurs dans le kit — au clavier, on ne peut pas le confondre
 * avec le survol.
 */

export type TeinteBrutale = 'jaune' | 'rose' | 'cyan' | 'menthe' | 'lavande' | 'blanc';

const TEINTES: Record<TeinteBrutale, string> = {
  jaune: '#ffd93d',
  rose: '#ff8fab',
  cyan: '#7ae0ff',
  menthe: '#8ce99a',
  lavande: '#c3aefb',
  blanc: '#ffffff',
};

const ENCRE = '#12100e';

/** Le focus, commun à tout le kit : décalé dehors, dans une teinte à part. */
const FOCUS =
  'focus-visible:outline focus-visible:outline-[3px] focus-visible:outline-offset-[3px] focus-visible:outline-[#3b5bff]';

/* -------------------------------------------------------------------------- */

export function BrutalButton({
  children,
  teinte = 'jaune',
  taille = 'moyen',
  pleineLargeur,
  className,
  style,
  ...props
}: {
  children: ReactNode;
  teinte?: TeinteBrutale;
  taille?: 'petit' | 'moyen' | 'grand';
  pleineLargeur?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const decalage = taille === 'petit' ? 3 : taille === 'grand' ? 6 : 5;
  const tailles = {
    petit: 'px-3 py-1.5 text-[13px] border-2',
    moyen: 'px-5 py-2.5 text-[15px] border-[3px]',
    grand: 'px-7 py-3.5 text-[17px] border-4',
  } as const;

  return (
    <>
      {/* Hors du <button> : un <style> dans un bouton serait invalide, même si
          React 19 le remonte de toute façon dans le <head>. */}
      <BrutalStyles />
      <button
      type="button"
      {...props}
      className={cn(
        'brut-relief inline-block font-extrabold uppercase tracking-wide',
        'transition-[translate,box-shadow] duration-75',
        'disabled:cursor-not-allowed disabled:opacity-45',
        tailles[taille],
        pleineLargeur && 'w-full',
        FOCUS,
        className,
      )}
      style={{
        background: TEINTES[teinte],
        borderColor: ENCRE,
        color: ENCRE,
        // `--d` porte la distance : l'ombre au repos et l'enfoncement au clic
        // en dérivent tous les deux, ils ne peuvent donc pas se désaccorder.
        ['--d' as string]: `${decalage}px`,
        ...style,
      }}
      >
        {children}
      </button>
    </>
  );
}

/* -------------------------------------------------------------------------- */

export function BrutalCard({
  children,
  titre,
  teinte = 'blanc',
  className,
}: {
  children?: ReactNode;
  titre?: ReactNode;
  teinte?: TeinteBrutale;
  className?: string;
}) {
  return (
    <div
      className={cn('border-[3px] p-5', className)}
      style={{
        background: TEINTES[teinte],
        borderColor: ENCRE,
        color: ENCRE,
        boxShadow: `7px 7px 0 ${ENCRE}`,
      }}
    >
      {titre && (
        <h3 className="mb-3 border-b-[3px] pb-2 text-[17px] font-extrabold uppercase tracking-wide" style={{ borderColor: ENCRE }}>
          {titre}
        </h3>
      )}
      <div className="text-[14px] leading-relaxed">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export function BrutalField({
  label,
  aide,
  className,
  id,
  ...props
}: { label: string; aide?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const idAide = aide && id ? `${id}-aide` : undefined;
  return (
    <div className={cn('grid gap-1.5', className)}>
      <label htmlFor={id} className="text-[13px] font-extrabold uppercase tracking-wide" style={{ color: ENCRE }}>
        {label}
      </label>
      <input
        id={id}
        aria-describedby={idAide}
        {...props}
        className={cn('border-[3px] px-3 py-2 text-[14px] font-medium outline-none', FOCUS)}
        style={{ background: '#fff', borderColor: ENCRE, color: ENCRE, boxShadow: `4px 4px 0 ${ENCRE}` }}
      />
      {aide && <p id={idAide} className="text-[12px] font-medium" style={{ color: '#4a4540' }}>{aide}</p>}
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export function BrutalBadge({
  children,
  teinte = 'cyan',
  className,
}: {
  children: ReactNode;
  teinte?: TeinteBrutale;
  className?: string;
}) {
  return (
    <span
      className={cn('inline-block border-2 px-2 py-0.5 text-[11.5px] font-extrabold uppercase tracking-wide', className)}
      style={{ background: TEINTES[teinte], borderColor: ENCRE, color: ENCRE, boxShadow: `3px 3px 0 ${ENCRE}` }}
    >
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Bandeau défilant.
 *
 * Le contenu est doublé et la translation s'arrête à la moitié exacte : la
 * boucle est alors invisible. Le second exemplaire est masqué aux lecteurs
 * d'écran, sans quoi le texte serait annoncé deux fois.
 */
export function BrutalTicker({
  children,
  teinte = 'jaune',
  vitesse = 18,
  className,
}: {
  children: ReactNode;
  teinte?: TeinteBrutale;
  vitesse?: number;
  className?: string;
}) {
  return (
    <div
      className={cn('overflow-hidden border-y-[3px]', className)}
      style={{ background: TEINTES[teinte], borderColor: ENCRE, color: ENCRE }}
    >
      <BrutalStyles />
      <div className="brut-ticker flex w-max" style={{ ['--v' as string]: `${vitesse}s` }}>
        {[0, 1].map((i) => (
          <div key={i} aria-hidden={i === 1} className="flex shrink-0 items-center gap-8 py-2 pr-8 text-[13px] font-extrabold uppercase tracking-widest">
            {children}
          </div>
        ))}
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** Le fond quadrillé qui va avec — un motif calculé, pas une image. */
export function BrutalStage({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div
      className={cn('p-6', className)}
      style={{
        background: '#f4f1e8',
        backgroundImage:
          'linear-gradient(#12100e14 1px, transparent 1px), linear-gradient(90deg, #12100e14 1px, transparent 1px)',
        backgroundSize: '22px 22px',
      }}
    >
      <BrutalStyles />
      {children}
    </div>
  );
}

/**
 * Les deux animations du kit.
 *
 * React 19 déduplique les `<style href precedence>` : le composant peut
 * l'appeler autant de fois qu'il veut, la feuille n'est posée qu'une fois.
 * `BrutalButton` et `BrutalTicker` l'incluent aussi, pour rester utilisables
 * sans `BrutalStage`.
 */
export function BrutalStyles() {
  useStyles('operateur-brutal', `
.brut-relief { box-shadow: var(--d) var(--d) 0 ${ENCRE}; }
.brut-relief:active:not(:disabled) { translate: var(--d) var(--d); box-shadow: 0 0 0 ${ENCRE}; }
.brut-ticker { animation: brut-defile var(--v) linear infinite; }
@keyframes brut-defile { to { translate: -50% 0; } }
@media (prefers-reduced-motion: reduce) {
  .brut-ticker { animation: none; }
  .brut-relief { transition: none; }
}
`);
  return null;
}
