/*
 * @id     cmscore.registry_components_magnetic_button
 * @do     magnetic_button
 * @role   donnee
 * @layer  ui
 * @human  client — module « magnetic-button ».
 */
import { useRef } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Bouton magnétique.
 *
 * Le bouton qui se déplace légèrement vers le curseur — un classique des sites
 * primés. Trois choses le séparent d'un gadget.
 *
 * **Rien ne passe par l'état React.** La position s'écrit dans deux variables
 * CSS ; bouger la souris ne provoque aucun rendu. Un `useState` mis à jour à
 * chaque `mousemove` déclencherait soixante rendus par seconde pour un bouton.
 *
 * **L'attraction est plafonnée et le retour est amorti.** Sans plafond, le
 * bouton s'échappe de sa zone cliquable et l'on ne peut plus l'atteindre — le
 * défaut le plus pénible de ce motif.
 *
 * **Il ne se déplace pas sous `prefers-reduced-motion`, ni au doigt.** Le
 * déplacement est déclenché par un pointeur fin ; sur un écran tactile il n'y a
 * pas de survol, donc rien à suivre.
 *
 * Le bouton reste un `<button>` : le mouvement est un ornement posé dessus, pas
 * un remplacement.
 */

export function MagneticButton({
  children,
  force = 0.35,
  rayon = 90,
  className,
  ...props
}: {
  children: ReactNode;
  /** Part du déplacement du curseur reprise par le bouton. 0 = immobile. */
  force?: number;
  /** Distance maximale, en px. Au-delà, le bouton ne suit plus. */
  rayon?: number;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  const ref = useRef<HTMLButtonElement>(null);

  const suivre = (e: React.PointerEvent<HTMLButtonElement>) => {
    // Pointeur fin uniquement : au doigt, il n'y a rien a suivre.
    if (e.pointerType !== 'mouse') return;
    const n = ref.current;
    if (!n) return;
    const r = n.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2);
    const dy = e.clientY - (r.top + r.height / 2);
    const d = Math.hypot(dx, dy);
    // Plafond : sans lui le bouton s'echappe de sa zone cliquable.
    const k = d > rayon ? (rayon / d) * force : force;
    n.style.setProperty('--mx', `${dx * k}px`);
    n.style.setProperty('--my', `${dy * k}px`);
  };

  const relacher = () => {
    const n = ref.current;
    if (!n) return;
    n.style.setProperty('--mx', '0px');
    n.style.setProperty('--my', '0px');
  };

  return (
    <>
      <MagneticStyles />
      <button
        ref={ref}
        type="button"
        onPointerMove={suivre}
        onPointerLeave={relacher}
        onBlur={relacher}
        {...props}
        className={cn(
          'st-magnetique inline-flex items-center gap-2 rounded-full px-6 py-3 text-[14px] font-medium',
          'bg-[color:var(--st-inverse-fond,#fff)] text-[color:var(--st-inverse-encre,#0b0c14)] hover:brightness-95',
          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-violet-400',
          className,
        )}
      >
        <span className="st-magnetique-texte">{children}</span>
      </button>
    </>
  );
}

export function MagneticStyles() {
  useStyles('operateur-magnetique', `
.st-magnetique {
  --mx: 0px; --my: 0px;
  translate: var(--mx) var(--my);
  transition: translate .45s cubic-bezier(.2,.8,.2,1), background-color .2s ease;
}
/* Le libelle suit un peu moins que la boite : c'est ce leger retard qui donne
   la sensation de matiere plutot que de deplacement rigide. */
.st-magnetique-texte {
  display: inline-flex; align-items: center; gap: inherit;
  translate: calc(var(--mx) * .25) calc(var(--my) * .25);
  transition: translate .55s cubic-bezier(.2,.8,.2,1);
}
@media (prefers-reduced-motion: reduce) {
  .st-magnetique, .st-magnetique-texte { translate: none; transition: none; }
}
/* Sur un pointeur grossier, aucun survol : on neutralise. */
@media (pointer: coarse) {
  .st-magnetique, .st-magnetique-texte { translate: none; }
}
`);
  return null;
}
