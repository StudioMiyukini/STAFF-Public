/*
 * @id     cmscore.registry_components_tilt_card
 * @do     tilt_card
 * @role   donnee
 * @layer  ui
 * @human  client — module « tilt-card ».
 */
import { useRef } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Carte inclinable.
 *
 * La carte qui bascule légèrement sous le curseur, avec un reflet qui suit. Ce
 * qui la rend utilisable plutôt que gadget :
 *
 * **La perspective est sur le PARENT, l'inclinaison sur l'enfant.** Mise sur le
 * même élément, la perspective se recalcule à chaque image et la carte se
 * déforme au lieu de tourner. C'est l'erreur qui fait qu'on croit l'effet
 * « cassé ».
 *
 * **Tout passe par des variables CSS.** Aucun rendu React pendant le mouvement ;
 * on peut en aligner vingt sans que la page rame.
 *
 * **L'angle reste petit.** Au-delà d'une dizaine de degrés le texte devient
 * pénible à lire et les bords crénelés. Six degrés suffisent à donner le relief.
 *
 * Neutralisée sous `prefers-reduced-motion` et sur pointeur grossier : au doigt,
 * il n'y a pas de survol à suivre.
 */

export function TiltCard({
  children,
  angle = 6,
  reflet = true,
  className,
}: {
  children: ReactNode;
  /** Inclinaison maximale, en degrés. Au-delà de 10, le texte devient pénible. */
  angle?: number;
  reflet?: boolean;
  className?: string;
}) {
  const cadre = useRef<HTMLDivElement>(null);

  const suivre = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const n = cadre.current;
    if (!n) return;
    const r = n.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width;
    const y = (e.clientY - r.top) / r.height;
    n.style.setProperty('--rx', `${(0.5 - y) * angle * 2}deg`);
    n.style.setProperty('--ry', `${(x - 0.5) * angle * 2}deg`);
    n.style.setProperty('--px', `${x * 100}%`);
    n.style.setProperty('--py', `${y * 100}%`);
  };

  const relacher = () => {
    const n = cadre.current;
    if (!n) return;
    n.style.setProperty('--rx', '0deg');
    n.style.setProperty('--ry', '0deg');
  };

  return (
    <>
      <TiltStyles />
      {/* La perspective vit sur le parent : sur le meme element, elle se
          recalcule a chaque image et la carte se deforme. */}
      <div ref={cadre} onPointerMove={suivre} onPointerLeave={relacher} className={cn('st-tilt-scene', className)}>
        <div className="st-tilt relative h-full overflow-hidden rounded-2xl border border-white/12 bg-white/[0.04]">
          {reflet && <span aria-hidden className="st-tilt-reflet" />}
          <div className="relative h-full">{children}</div>
        </div>
      </div>
    </>
  );
}

export function TiltStyles() {
  useStyles('operateur-tilt', `
.st-tilt-scene {
  --rx: 0deg; --ry: 0deg; --px: 50%; --py: 50%;
  perspective: 900px;
}
.st-tilt {
  transform: rotateX(var(--rx)) rotateY(var(--ry));
  transform-style: preserve-3d;
  transition: transform .35s cubic-bezier(.2,.8,.2,1);
}
.st-tilt-reflet {
  position: absolute; inset: 0; pointer-events: none;
  background: radial-gradient(320px circle at var(--px) var(--py), rgba(255,255,255,.14), transparent 65%);
  transition: opacity .3s ease;
}
@media (prefers-reduced-motion: reduce) {
  .st-tilt { transform: none; transition: none; }
}
@media (pointer: coarse) {
  .st-tilt { transform: none; }
  .st-tilt-reflet { display: none; }
}
`);
  return null;
}
