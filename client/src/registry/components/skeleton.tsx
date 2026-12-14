import { cn } from '@/lib/cn';

/**
 * Bloc de chargement.
 *
 * `aria-hidden` et `aria-busy` sur le conteneur : un lecteur d'ecran n'a rien a
 * faire d'une suite de rectangles gris, il doit entendre « chargement » une
 * fois. L'animation disparait sous `prefers-reduced-motion` — un scintillement
 * permanent sur toute une page est difficilement supportable.
 */
/*
 * @id     cmscore.kit_skeleton
 * @do     afficher_squelette_chargement
 * @role   ui
 * @layer  ui
 * @human  Squelette de chargement : forme grise animée en attendant le contenu.
 */
export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return (
    <div
      aria-hidden
      style={style}
      className={cn('animate-pulse rounded-md bg-[color:var(--st-voile,rgba(255,255,255,.04))] motion-reduce:animate-none', className)}
    />
  );
}

/** Groupe de squelettes, annonce une seule fois. */
export function SkeletonGroup({ children, libelle = 'Chargement…' }: { children: React.ReactNode; libelle?: string }) {
  return (
    <div aria-busy="true" aria-live="polite">
      <span className="sr-only">{libelle}</span>
      {children}
    </div>
  );
}
