/*
 * @id     cmscore.registry_components_neon_kit
 * @do     definir_types_teinte_neon
 * @role   donnee
 * @layer  ui
 * @human  client — module « neon-kit ».
 */
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Kit enseigne au néon.
 *
 * ---------------------------------------------------------------------------
 * La recette : une pile d'ombres, pas une ombre floue
 * ---------------------------------------------------------------------------
 * Une seule `text-shadow` très floutée donne un halo plat et laiteux. Un vrai
 * tube ne s'éteint pas d'un coup : la lumière décroît. On empile donc quatre
 * ombres de la même teinte, de plus en plus larges et de moins en moins
 * opaques. C'est cette **décroissance** qui fait la lueur, et elle ne coûte
 * qu'une déclaration.
 *
 * Le cœur du tube reste presque blanc. Un néon vu de près est saturé sur les
 * bords et brûlé au centre — colorer le trait à fond et laisser la couleur au
 * halo est ce qui sépare l'enseigne du texte simplement coloré.
 *
 * ---------------------------------------------------------------------------
 * Le tube éteint
 * ---------------------------------------------------------------------------
 * `eteint` ne se contente pas de baisser l'opacité : le verre d'un tube coupé
 * reste visible, gris et mat. On garde donc le trait, on retire toute lueur, et
 * on désature. C'est ce contraste allumé/éteint qui rend l'enseigne crédible.
 *
 * ---------------------------------------------------------------------------
 * Le scintillement, et pourquoi il est désactivé par défaut
 * ---------------------------------------------------------------------------
 * Un clignotement rapide et à fort contraste est un risque de crise chez les
 * personnes photosensibles ; les critères d'accessibilité fixent la limite à
 * trois par seconde. Le scintillement proposé ici reste très en dessous, sur un
 * cycle long et irrégulier, mais il n'est **pas** actif sans demande explicite,
 * et `prefers-reduced-motion` le coupe de toute façon.
 */

export type TeinteNeon = 'rose' | 'cyan' | 'ambre' | 'menthe' | 'violet' | 'rouge';

const TEINTES: Record<TeinteNeon, string> = {
  rose: '#ff4fa3',
  cyan: '#3fe9ff',
  ambre: '#ffb43f',
  menthe: '#5cffb1',
  violet: '#a77bff',
  rouge: '#ff5470',
};

export function NeonStyles() {
  useStyles('operateur-neon', `
.neon {
  --n: #ff4fa3;
  color: #fff5fb;
  text-shadow:
    0 0 4px var(--n),
    0 0 11px var(--n),
    0 0 24px color-mix(in srgb, var(--n) 70%, transparent),
    0 0 48px color-mix(in srgb, var(--n) 40%, transparent);
}
.neon-eteint {
  color: #6b6470;
  text-shadow: none;
}
.neon-tube {
  border: 2px solid var(--n);
  box-shadow:
    0 0 4px var(--n),
    0 0 12px color-mix(in srgb, var(--n) 65%, transparent),
    inset 0 0 8px color-mix(in srgb, var(--n) 45%, transparent);
}
.neon-tube-eteint {
  border-color: #4a4550;
  box-shadow: none;
}
.neon-clic { transition: filter .15s ease, translate .15s ease; }
.neon-clic:hover:not(:disabled) { filter: brightness(1.18); }
.neon-clic:active:not(:disabled) { translate: 0 1px; }
.neon-clic:focus-visible { outline: 2px solid #fff; outline-offset: 3px; }

/* Cycle long et irregulier : loin des trois par seconde qui posent un risque. */
.neon-scintille { animation: neon-bat 7s linear infinite; }
@keyframes neon-bat {
  0%, 42%, 46%, 61%, 65%, 100% { opacity: 1; }
  44%, 63% { opacity: .34; }
}
@media (prefers-reduced-motion: reduce) {
  .neon-scintille { animation: none; }
  .neon-clic { transition: none; }
}

.neon-mur {
  background:
    radial-gradient(120% 90% at 50% 0%, rgba(255,255,255,.05), transparent 60%),
    repeating-linear-gradient(90deg, rgba(255,255,255,.022) 0 1px, transparent 1px 46px),
    repeating-linear-gradient(0deg, rgba(255,255,255,.022) 0 1px, transparent 1px 46px),
    #0a0710;
}
`);
  return null;
}

/* -------------------------------------------------------------------------- */

export function NeonSign({
  children,
  teinte = 'rose',
  taille = 'moyen',
  eteint = false,
  scintille = false,
  className,
}: {
  children: ReactNode;
  teinte?: TeinteNeon;
  taille?: 'petit' | 'moyen' | 'grand';
  eteint?: boolean;
  /** Désactivé par défaut. Voir la note sur la photosensibilité. */
  scintille?: boolean;
  className?: string;
}) {
  const tailles = {
    petit: 'text-[clamp(1rem,3vw,1.4rem)]',
    moyen: 'text-[clamp(1.6rem,5vw,2.6rem)]',
    grand: 'text-[clamp(2.2rem,8vw,4.4rem)]',
  } as const;

  return (
    <span
      className={cn(
        'inline-block font-bold tracking-[0.04em]',
        eteint ? 'neon-eteint' : 'neon',
        !eteint && scintille && 'neon-scintille',
        tailles[taille],
        className,
      )}
      style={{ ['--n' as string]: TEINTES[teinte] }}
    >
      <NeonStyles />
      {children}
    </span>
  );
}

/* -------------------------------------------------------------------------- */

export function NeonButton({
  children,
  teinte = 'cyan',
  eteint = false,
  className,
  ...props
}: {
  children: ReactNode;
  teinte?: TeinteNeon;
  eteint?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <>
      <NeonStyles />
      <button
        type="button"
        {...props}
        className={cn(
          'neon-clic rounded-full px-6 py-2.5 text-[13px] font-bold uppercase tracking-[0.16em] outline-none',
          eteint ? 'neon-tube-eteint neon-eteint' : 'neon-tube neon',
          'disabled:cursor-not-allowed disabled:opacity-40',
          className,
        )}
        style={{ ['--n' as string]: TEINTES[teinte] }}
      >
        {children}
      </button>
    </>
  );
}

/* -------------------------------------------------------------------------- */

export function NeonPanel({
  children,
  titre,
  teinte = 'violet',
  className,
}: {
  children?: ReactNode;
  titre?: ReactNode;
  teinte?: TeinteNeon;
  className?: string;
}) {
  return (
    <div
      className={cn('neon-tube rounded-2xl p-5', className)}
      style={{ ['--n' as string]: TEINTES[teinte], background: 'rgba(10,7,16,.72)' }}
    >
      <NeonStyles />
      {titre && (
        <h3 className="neon mb-3 text-[15px] font-bold uppercase tracking-[0.14em]" style={{ ['--n' as string]: TEINTES[teinte] }}>
          {titre}
        </h3>
      )}
      <div className="text-[13.5px] leading-relaxed text-white/70">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** Un tube nu — trait de séparation, encadrement, soulignement. */
export function NeonTube({
  teinte = 'rose',
  epaisseur = 3,
  vertical = false,
  eteint = false,
  className,
}: {
  teinte?: TeinteNeon;
  epaisseur?: number;
  vertical?: boolean;
  eteint?: boolean;
  className?: string;
}) {
  const t = TEINTES[teinte];
  return (
    <span
      aria-hidden
      className={cn('block rounded-full', className)}
      style={{
        background: eteint ? '#4a4550' : t,
        width: vertical ? epaisseur : '100%',
        height: vertical ? '100%' : epaisseur,
        boxShadow: eteint
          ? 'none'
          : `0 0 ${epaisseur * 2}px ${t}, 0 0 ${epaisseur * 6}px color-mix(in srgb, ${t} 55%, transparent)`,
      }}
    >
      <NeonStyles />
    </span>
  );
}

/* -------------------------------------------------------------------------- */

/** Le mur de briques sombre derrière l'enseigne — un motif calculé. */
export function NeonWall({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div className={cn('neon-mur', className)}>
      <NeonStyles />
      {children}
    </div>
  );
}
