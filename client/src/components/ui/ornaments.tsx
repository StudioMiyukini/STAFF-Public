import { useId } from 'react';
import { cn } from '@/lib/cn';

/**
 * Ornements de jeu de rôle à taille d'icône : rose des vents, dé à vingt
 * faces, filet à losange.
 *
 * Tous en SVG en ligne, sans police d'icônes ni fichier externe : ils se
 * recolorent, restent nets à tous les zooms et ne coûtent aucune requête.
 *
 * Ils sont **décoratifs** et masqués aux lecteurs d'écran (`aria-hidden`). Un
 * ornement porteur de sens — le dé d'un bouton « Lancer » — doit laisser le sens
 * au libellé du bouton, pas à l'image.
 *
 * La rose prend un identifiant de dégradé unique par instance (`useId`) : deux
 * roses sur la même page avec un identifiant fixe se partageraient le premier
 * dégradé rencontré, et la seconde disparaîtrait si la première est retirée.
 */

/*
 * @id     ui.ornaments.CompassRose
 * @do     dessiner_rose_des_vents
 * @role   ui
 * @layer  ui
 * @human  Rose des vents à huit branches dorée, emblème de marque ou ornement de titre.
 */
export function CompassRose({
  taille = 46,
  teintes = ['#fff1bf', '#f0c95f', '#a8761f'],
  className,
}: {
  taille?: number;
  /** Trois arrêts du dégradé : reflet, corps, ombre. */
  teintes?: [string, string, string];
  className?: string;
}) {
  const g = `rose-${useId().replace(/:/g, '')}`;
  return (
    <svg
      className={cn('shrink-0', className)}
      width={taille}
      height={taille}
      viewBox="0 0 64 64"
      aria-hidden="true"
      style={{ filter: 'drop-shadow(0 2px 4px rgba(3,10,30,.5))' }}
    >
      <defs>
        <linearGradient id={g} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={teintes[0]} />
          <stop offset=".45" stopColor={teintes[1]} />
          <stop offset="1" stopColor={teintes[2]} />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="17" fill="none" stroke={`url(#${g})`} strokeWidth="1.6" />
      <circle cx="32" cy="32" r="21.5" fill="none" stroke={`url(#${g})`} strokeWidth=".8" opacity=".7" />
      <path fill={`url(#${g})`} d="M32 4 36 28 60 32 36 36 32 60 28 36 4 32 28 28Z" />
      <path fill={`url(#${g})`} opacity=".85" d="M32 32 47 17 38.5 34ZM32 32 47 47 29.5 38.5ZM32 32 17 47 25.5 29.5ZM32 32 17 17 34.5 25.5Z" />
      <path fill="#000" opacity=".28" d="M32 4 32 32 28 28ZM60 32 32 32 36 28ZM32 60 32 32 36 36ZM4 32 32 32 28 36Z" />
      <circle cx="32" cy="32" r="2.6" fill="#fff6d6" />
    </svg>
  );
}

/*
 * @id     ui.ornaments.D20Icon
 * @do     dessiner_de_vingt
 * @role   ui
 * @layer  ui
 * @human  Dé à vingt faces au trait, à la couleur du texte, pour les boutons de jet.
 */
export function D20Icon({ taille = 20, epaisseur = 1.6, className }: { taille?: number; epaisseur?: number; className?: string }) {
  return (
    <svg
      className={className}
      width={taille}
      height={taille}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={epaisseur}
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 2 21 7v10l-9 5-9-5V7Z" />
      <path d="M12 7.5 17 15.5H7Z" />
      <path d="M12 2v5.5M21 7l-4 8.5M3 7l4 8.5M7 15.5 3 17M17 15.5 21 17M7 15.5 12 22l5-6.5" />
    </svg>
  );
}

/*
 * @id     ui.ornaments.OrnamentRule
 * @do     dessiner_filet_losange
 * @role   ui
 * @layer  ui
 * @human  Filet doré qui s'efface aux deux bouts, avec un losange au centre, sous un titre.
 */
export function OrnamentRule({
  largeur = 220,
  teinte = '#f3d27a',
  className,
}: {
  /** En pixels, ou `'100%'`. */
  largeur?: number | string;
  teinte?: string;
  className?: string;
}) {
  return (
    <span className={cn('flex items-center gap-1.5', className)} style={{ width: largeur, maxWidth: '100%' }} aria-hidden="true">
      <span className="h-px flex-1" style={{ background: `linear-gradient(90deg, transparent, ${teinte})` }} />
      <svg width="22" height="11" viewBox="0 0 24 12" className="shrink-0" fill={teinte} stroke={teinte} strokeWidth="1">
        <path d="M12 0 15 6 12 12 9 6Z" />
        <path d="M2 6h6M16 6h6" />
      </svg>
      <span className="h-px flex-1" style={{ background: `linear-gradient(90deg, ${teinte}, transparent)` }} />
    </span>
  );
}
