/*
 * @id     cmscore.registry_components_counter
 * @do     counter
 * @role   donnee
 * @layer  ui
 * @human  client — module « counter ».
 */
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';

/**
 * Nombre qui compte jusqu'a sa valeur, quand il entre dans l'ecran.
 *
 * Deux precautions qui manquent a la plupart des implementations :
 *
 *   • le comptage ne demarre qu'a l'apparition, pas au montage — sinon
 *     l'animation est finie avant que le visiteur n'arrive dessus ;
 *   • sous `prefers-reduced-motion`, la valeur finale s'affiche directement.
 *     Un chiffre qui defile est exactement le genre de mouvement que ce reglage
 *     demande d'eviter.
 */
export function Counter({
  valeur,
  duree = 1400,
  prefixe = '',
  suffixe = '',
  className,
}: {
  valeur: number;
  duree?: number;
  prefixe?: string;
  suffixe?: string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(0);
  /** Dernière cible animée. Sert à repartir quand la valeur change après coup. */
  const cible = useRef<number | null>(null);
  const vu = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setN(valeur); return; }

    // Une valeur qui arrive d'une API APRES le montage doit relancer le compte :
    // sans cela, un compteur branché sur une requête reste bloqué à zéro.
    const animer = () => {
      if (cible.current === valeur) return;
      cible.current = valeur;
      const depuis = n;
      const depart = performance.now();
      const pas = (t: number) => {
        const p = Math.min((t - depart) / duree, 1);
        // Sortie en douceur : le compteur ralentit en approchant, ce qui rend
        // l'arrivee lisible au lieu de s'arreter net.
        setN(Math.round(depuis + (valeur - depuis) * (1 - Math.pow(1 - p, 3))));
        if (p < 1) requestAnimationFrame(pas);
      };
      requestAnimationFrame(pas);
    };

    if (vu.current) { animer(); return; }

    const io = new IntersectionObserver((entrees) => {
      if (!entrees[0]?.isIntersecting) return;
      vu.current = true;
      io.disconnect();
      animer();
    }, { threshold: 0.4 });

    io.observe(el);
    return () => io.disconnect();
    // `n` est volontairement absent : le relire relancerait a chaque image.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [valeur, duree]);

  return (
    <span ref={ref} className={cn('tabular-nums', className)}>
      {prefixe}{n.toLocaleString('fr-FR')}{suffixe}
    </span>
  );
}
