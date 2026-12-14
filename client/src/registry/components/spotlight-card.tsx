import { useRef, type CSSProperties, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Carte dont la bordure s'illumine sous le curseur.
 *
 * Inspire d'un motif repandu (Aceternity UI, MIT) — https://ui.aceternity.com
 *
 * La position du pointeur est ecrite dans deux variables CSS plutot que dans
 * l'etat React : bouger la souris ne doit pas declencher un rendu a chaque
 * pixel. Le halo est purement CSS, et disparait au clavier comme au tactile,
 * ou il n'aurait aucun sens.
 */
/*
 * @id     cmscore.kit_spotlightCard
 * @do     eclairer_carte_survol
 * @role   ui
 * @layer  ui
 * @human  Carte à projecteur : halo lumineux qui suit le curseur au survol.
 */
export function SpotlightCard({
  children,
  className,
  style,
  couleur = 'rgba(139,92,246,.22)',
  rayon = 260,
}: {
  children: ReactNode;
  className?: string;
  /** Fusionne avec les variables du halo. Utile pour un delai d'apparition. */
  style?: CSSProperties;
  couleur?: string;
  rayon?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div
      ref={ref}
      onPointerMove={(e) => {
        const el = ref.current;
        if (!el || e.pointerType !== 'mouse') return;
        const r = el.getBoundingClientRect();
        el.style.setProperty('--sx', `${e.clientX - r.left}px`);
        el.style.setProperty('--sy', `${e.clientY - r.top}px`);
      }}
      className={cn(
        'group relative overflow-hidden rounded-2xl border border-[color:var(--st-filet,rgba(255,255,255,.12))] bg-[color:var(--st-voile,rgba(255,255,255,.04))] p-5',
        className,
      )}
      style={{ ['--sx' as string]: '50%', ['--sy' as string]: '50%' , ...style }}
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background: `radial-gradient(${rayon}px circle at var(--sx) var(--sy), ${couleur}, transparent 70%)` }}
      />
      <div className="relative">{children}</div>
    </div>
  );
}
