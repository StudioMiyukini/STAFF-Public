/*
 * @id     cmscore.registry_components_rotating_words
 * @do     afficher_composant
 * @role   composant
 * @layer  ui
 * @human  Registre de composants : « rotating-words ».
 */
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

/**
 * Fait défiler plusieurs mots à la même place.
 *
 * Le point qui compte : les variantes sont EMPILÉES en grille (toutes en
 * `col-start-1 row-start-1`). La boîte prend donc la largeur du mot le plus
 * long et ne bouge plus — sans cela, la ligne suivante du titre saute à chaque
 * changement, ce qui donne une impression de page cassée.
 */
export function RotatingWords({
  mots,
  intervalle = 3200,
  className,
  classeActive = 'bg-gradient-to-r from-violet-400 via-sky-400 to-cyan-300 bg-clip-text text-transparent',
}: {
  mots: string[];
  intervalle?: number;
  className?: string;
  classeActive?: string;
}) {
  const [i, setI] = useState(0);
  const [anime, setAnime] = useState(true);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const suivre = () => setAnime(!mq.matches);
    suivre();
    mq.addEventListener('change', suivre);
    return () => mq.removeEventListener('change', suivre);
  }, []);

  useEffect(() => {
    if (!anime || mots.length < 2) return;
    const t = setInterval(() => setI((n) => (n + 1) % mots.length), intervalle);
    return () => clearInterval(t);
  }, [anime, intervalle, mots.length]);

  return (
    <span className={cn('relative inline-grid align-bottom', className)}>
      {mots.map((m, k) => (
        <span
          key={m}
          aria-hidden={k !== i}
          className={cn(
            'col-start-1 row-start-1 transition-all duration-500',
            classeActive,
            k === i ? 'opacity-100 blur-0' : 'pointer-events-none opacity-0 blur-[6px]',
          )}
        >
          {m}
        </span>
      ))}
    </span>
  );
}
