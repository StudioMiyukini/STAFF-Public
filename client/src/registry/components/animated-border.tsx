/*
 * @id     cmscore.registry_components_animated_border
 * @do     definir_types_variante_bord
 * @role   donnee
 * @layer  ui
 * @human  client — module « animated-border ».
 */
import type { CSSProperties, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Bordures animées — huit effets, un seul composant.
 *
 * ---------------------------------------------------------------------------
 * D'où ça vient
 * ---------------------------------------------------------------------------
 * Le genre est un classique des galeries de CodePen. Aucun code n'en est repris :
 * ces effets reposent sur quatre techniques CSS publiques et documentées, et
 * c'est de ces techniques que part cette implémentation.
 *
 *   • un dégradé **conique** qui tourne, découpé en anneau par un masque ;
 *   • des **traits** en `scaleX` / `scaleY` dont on choisit l'origine — c'est
 *     l'origine, et elle seule, qui fait la différence entre un trait qui se
 *     dessine et un trait qui se ferme ;
 *   • un **`box-shadow`** en anneau, qui épaissit sans jamais décaler la mise en
 *     page — contrairement à `border-width`, qui pousse tout le contenu ;
 *   • un **`stroke-dashoffset`** SVG pour les tirets qui défilent.
 *
 * ---------------------------------------------------------------------------
 * Les deux pièges du genre
 * ---------------------------------------------------------------------------
 * Presque toutes les démos de ce type se déclenchent au `:hover` seul. Au
 * clavier et au doigt, l'effet n'existe donc pas — et quand il porte une
 * information (« cette carte est sélectionnable »), l'information disparaît
 * avec lui. Ici chaque effet de survol répond aussi à `:focus-within`.
 *
 * Le second : une bordure qui bat en permanence dans le coin de l'œil est
 * épuisante pour qui y est sensible. Les variantes continues s'arrêtent sous
 * `prefers-reduced-motion` et gardent leur état visible plutôt que de
 * disparaître.
 */

export type VarianteBord =
  /** Quatre équerres qui s'allongent depuis les coins. Au survol. */
  | 'coins'
  /** Le trait se dessine d'un coin et fait le tour. Au survol. */
  | 'trace'
  /** Haut et bas s'ouvrent depuis le centre, puis les côtés. Au survol. */
  | 'rideau'
  /** Une barre verticale se déploie à gauche. Au survol. */
  | 'accent'
  /** L'anneau épaissit sans décaler quoi que ce soit. Au survol. */
  | 'epaisseur'
  /** Dégradé conique en rotation continue. */
  | 'conique'
  /** Tirets qui défilent le long du contour. */
  | 'pointille'
  /** L'anneau respire. */
  | 'pulsation';

/**
 * Les variantes qui tournent en boucle, par opposition à celles qui attendent
 * le survol ou le focus. Utile pour n'en autoriser qu'une par écran : trois
 * bordures qui battent en même temps, c'est deux de trop.
 */
export const BORDS_CONTINUS: readonly VarianteBord[] = ['conique', 'pointille', 'pulsation'];

/**
 * La feuille de style, posée une seule fois par `useStyles`.
 *
 * Cent bordures sur une page n'en posent qu'un exemplaire dans le `<head>` :
 * c'est l'identifiant de l'élément qui fait la déduplication, pas la version de
 * React.
 */
const CSS = `
.mb { position: relative; isolation: isolate; }
.mb-contenu { position: relative; z-index: 1; height: 100%; }
.mb-couche {
  position: absolute; inset: 0; pointer-events: none;
  border-radius: var(--mb-r);
}

/* --- coins : quatre équerres ------------------------------------------- */
.mb-coin {
  position: absolute; width: var(--mb-coin); height: var(--mb-coin);
  border: 0 solid var(--mb-c);
  transition: width .32s cubic-bezier(.2,.7,.3,1), height .32s cubic-bezier(.2,.7,.3,1);
}
.mb-coin-hg { top: 0; left: 0; border-top-width: var(--mb-e); border-left-width: var(--mb-e); border-top-left-radius: var(--mb-r); }
.mb-coin-hd { top: 0; right: 0; border-top-width: var(--mb-e); border-right-width: var(--mb-e); border-top-right-radius: var(--mb-r); }
.mb-coin-bg { bottom: 0; left: 0; border-bottom-width: var(--mb-e); border-left-width: var(--mb-e); border-bottom-left-radius: var(--mb-r); }
.mb-coin-bd { bottom: 0; right: 0; border-bottom-width: var(--mb-e); border-right-width: var(--mb-e); border-bottom-right-radius: var(--mb-r); }
.mb:hover .mb-coin, .mb:focus-within .mb-coin { width: 42%; height: 42%; }

/* --- traits : trace et rideau ------------------------------------------- */
.mb-trait { position: absolute; background: var(--mb-c); transition: transform .3s ease; }
.mb-trait-h { left: 0; right: 0; height: var(--mb-e); transform: scaleX(0); }
.mb-trait-v { top: 0; bottom: 0; width: var(--mb-e); transform: scaleY(0); }
.mb:hover .mb-trait, .mb:focus-within .mb-trait { transform: scale(1); }

/* Le tour de piste : chaque côté attend le précédent. */
.mb-trace .mb-trait-1 { top: 0; transform-origin: left; }
.mb-trace .mb-trait-2 { right: 0; transform-origin: top; transition-delay: .12s; }
.mb-trace .mb-trait-3 { bottom: 0; transform-origin: right; transition-delay: .24s; }
.mb-trace .mb-trait-4 { left: 0; transform-origin: bottom; transition-delay: .36s; }
.mb-trace:hover .mb-trait-4, .mb-trace:focus-within .mb-trait-4 { transition-delay: .36s; }

/* Le rideau : tout part du milieu, en même temps. */
.mb-rideau .mb-trait { transform-origin: center; }
.mb-rideau .mb-trait-1 { top: 0; }
.mb-rideau .mb-trait-3 { bottom: 0; }
.mb-rideau .mb-trait-2 { right: 0; transition-delay: .1s; }
.mb-rideau .mb-trait-4 { left: 0; transition-delay: .1s; }

/* --- accent : la barre de gauche ---------------------------------------- */
.mb-barre {
  position: absolute; top: 0; bottom: 0; left: 0; width: var(--mb-accent);
  background: var(--mb-c); border-radius: var(--mb-r) 0 0 var(--mb-r);
  transform: scaleY(0); transform-origin: top;
  transition: transform .3s cubic-bezier(.2,.7,.3,1);
}
.mb:hover .mb-barre, .mb:focus-within .mb-barre { transform: scaleY(1); }

/* --- épaisseur : box-shadow, donc aucun décalage ------------------------ */
.mb-anneau {
  box-shadow: 0 0 0 var(--mb-e) var(--mb-c);
  transition: box-shadow .28s ease;
}
.mb:hover .mb-anneau, .mb:focus-within .mb-anneau {
  box-shadow: 0 0 0 calc(var(--mb-e) * 4) var(--mb-c);
}

/* --- conique : l'anneau découpé au masque ------------------------------- */
.mb-masque {
  overflow: hidden;
  padding: var(--mb-e);
  -webkit-mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  -webkit-mask-composite: xor;
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0);
  mask-composite: exclude;
}
.mb-rotor {
  position: absolute; left: 50%; top: 50%;
  width: 180%; aspect-ratio: 1;
  translate: -50% -50%;
  background: conic-gradient(from 0deg, transparent 0 55%, var(--mb-c) 76%, var(--mb-c2) 90%, transparent 100%);
  animation: mb-tourne var(--mb-d) linear infinite;
}
@keyframes mb-tourne { to { rotate: 1turn; } }

/* --- pulsation ---------------------------------------------------------- */
.mb-pulse {
  box-shadow: 0 0 0 var(--mb-e) var(--mb-c);
  animation: mb-respire var(--mb-d) ease-in-out infinite;
}
@keyframes mb-respire { 0%, 100% { opacity: .2 } 50% { opacity: 1 } }

/* --- pointillé ---------------------------------------------------------- */
.mb-tirets { animation: mb-defile var(--mb-d) linear infinite; }
@keyframes mb-defile { to { stroke-dashoffset: -4; } }

/* --- lueur : un halo flou par-dessus l'anneau --------------------------- */
.mb-lueur { box-shadow: 0 0 18px 1px var(--mb-c); opacity: .55; }

/* --- mouvement réduit ---------------------------------------------------
   On coupe les boucles, jamais la visibilité : une bordure qui ne bat plus
   reste une bordure, une bordure supprimée est une information perdue. */
@media (prefers-reduced-motion: reduce) {
  .mb-rotor, .mb-pulse, .mb-tirets { animation: none; }
  .mb-pulse { opacity: .8; }
  .mb-trait, .mb-coin, .mb-barre, .mb-anneau { transition: none; }
}
`;

export function AnimatedBorder({
  variante = 'trace',
  children,
  couleur = '#8b5cf6',
  couleurSecondaire = '#06b6d4',
  rayon = 14,
  epaisseur = 1,
  duree = 4,
  lueur = false,
  className,
  style,
}: {
  variante?: VarianteBord;
  children?: ReactNode;
  couleur?: string;
  /** Seconde teinte du dégradé conique. Ignorée ailleurs. */
  couleurSecondaire?: string;
  rayon?: number;
  epaisseur?: number;
  /** Durée d'un cycle, en secondes. Ne concerne que les variantes continues. */
  duree?: number;
  /** Ajoute un halo flou de la même teinte. */
  lueur?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const variables = {
    '--mb-r': `${rayon}px`,
    '--mb-e': `${epaisseur}px`,
    '--mb-c': couleur,
    '--mb-c2': couleurSecondaire,
    '--mb-d': `${duree}s`,
    '--mb-coin': `${Math.max(10, rayon + 6)}px`,
    '--mb-accent': `${Math.max(2, epaisseur * 3)}px`,
    ...style,
  } as CSSProperties;

  useStyles('operateur-bord-anime', CSS);

  return (
    <div className={cn('mb', `mb-${variante}`, className)} style={variables}>
      
      {variante === 'coins' && (
        <span aria-hidden className="mb-couche">
          <span className="mb-coin mb-coin-hg" />
          <span className="mb-coin mb-coin-hd" />
          <span className="mb-coin mb-coin-bg" />
          <span className="mb-coin mb-coin-bd" />
        </span>
      )}

      {(variante === 'trace' || variante === 'rideau') && (
        <span aria-hidden className="mb-couche" style={{ overflow: 'hidden' }}>
          <span className="mb-trait mb-trait-h mb-trait-1" />
          <span className="mb-trait mb-trait-v mb-trait-2" />
          <span className="mb-trait mb-trait-h mb-trait-3" />
          <span className="mb-trait mb-trait-v mb-trait-4" />
        </span>
      )}

      {variante === 'accent' && (
        <span aria-hidden className="mb-couche">
          <span className="mb-barre" />
        </span>
      )}

      {variante === 'epaisseur' && <span aria-hidden className="mb-couche mb-anneau" />}

      {variante === 'pulsation' && <span aria-hidden className="mb-couche mb-pulse" />}

      {variante === 'conique' && (
        <span aria-hidden className="mb-couche mb-masque">
          <span className="mb-rotor" />
        </span>
      )}

      {variante === 'pointille' && (
        /* `pathLength={100}` renormalise le contour : les tirets se comptent
           alors en centièmes du périmètre, quelle que soit la taille de la
           boîte. 2 + 2 divise 100 — la boucle se referme sans raccord.
           Le SVG est rentré d'un demi-trait plutôt que la géométrie du `rect`
           calculée en `calc()` : `calc()` n'est pas fiable dans un attribut de
           géométrie SVG, il l'est dans une déclaration CSS. */
        <svg
          aria-hidden
          className="mb-couche"
          style={{ inset: epaisseur / 2 }}
          width="100%"
          height="100%"
          preserveAspectRatio="none"
        >
          <rect
            className="mb-tirets"
            x="0"
            y="0"
            width="100%"
            height="100%"
            rx={Math.max(0, rayon - epaisseur / 2)}
            fill="none"
            stroke={couleur}
            strokeWidth={epaisseur}
            pathLength={100}
            strokeDasharray="2 2"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}

      {lueur && <span aria-hidden className="mb-couche mb-lueur" />}

      <div className="mb-contenu">{children}</div>
    </div>
  );
}
