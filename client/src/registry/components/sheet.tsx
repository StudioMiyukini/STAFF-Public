/*
 * @id     cmscore.registry_components_sheet
 * @do     sheet
 * @role   donnee
 * @layer  ui
 * @human  client — module « sheet ».
 */
import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Panneau glissant — latéral sur grand écran, remontant sur téléphone.
 *
 * Bâti sur `<dialog>`, comme la modale : la mise au premier plan, le piège à
 * focus et la fermeture à Échap sont natifs. Ce qui reste à faire tient en deux
 * points.
 *
 * **Le défilement du fond.** Un panneau ouvert au-dessus d'une page qui défile
 * encore donne l'impression que le doigt glisse sur la mauvaise couche. On fige
 * donc le corps, en compensant la largeur de la barre de défilement — sans quoi
 * la page saute de quinze pixels à l'ouverture.
 *
 * **La poignée du bas.** Sur téléphone, un panneau qui remonte doit se fermer
 * en le tirant vers le bas. La poignée est ici un vrai bouton, pas un simple
 * trait décoratif : au clavier, tirer n'existe pas.
 */

export function Sheet({
  ouvert,
  onClose,
  titre,
  description,
  children,
  pied,
  cote = 'droite',
  largeur = 400,
  className,
}: {
  ouvert: boolean;
  onClose: () => void;
  titre: string;
  description?: string;
  children?: ReactNode;
  pied?: ReactNode;
  /** Sous 640 px, tout remonte du bas quel que soit ce réglage. */
  cote?: 'droite' | 'gauche';
  largeur?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (ouvert && !d.open) d.showModal();
    if (!ouvert && d.open) d.close();
  }, [ouvert]);

  useEffect(() => {
    if (!ouvert) return;
    // La compensation evite le saut de la page a l'ouverture.
    const barre = window.innerWidth - document.documentElement.clientWidth;
    const avant = document.body.style.cssText;
    document.body.style.overflow = 'hidden';
    if (barre > 0) document.body.style.paddingRight = `${barre}px`;
    return () => { document.body.style.cssText = avant; };
  }, [ouvert]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        // `::backdrop` ne recoit pas les clics : on compare au rectangle.
        const r = e.currentTarget.getBoundingClientRect();
        const dedans = e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
        if (!dedans) onClose();
      }}
      aria-label={titre}
      style={{ maxWidth: largeur }}
      className={cn(
        'm-0 max-h-none w-full bg-transparent p-0 text-white backdrop:bg-black/60',
        'max-sm:mt-auto max-sm:max-h-[85dvh] max-sm:!max-w-none',
        cote === 'droite' ? 'sm:ml-auto sm:mr-0 sm:h-dvh' : 'sm:ml-0 sm:mr-auto sm:h-dvh',
        className,
      )}
    >
      <div className="flex h-full flex-col border border-white/12 bg-[#0d0e17] max-sm:rounded-t-2xl sm:h-dvh">
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer le panneau"
          className="mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-full bg-white/20 hover:bg-white/35 sm:hidden"
        />

        <header className="flex items-start gap-3 border-b border-white/10 p-5">
          <div className="min-w-0 flex-1">
            <h2 className="text-[15px] font-semibold">{titre}</h2>
            {description && <p className="mt-1 text-[13px] text-white/50">{description}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="grid size-8 shrink-0 place-items-center rounded-lg text-white/50 hover:bg-white/10 hover:text-white"
          >
            <X className="size-4" />
          </button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-5 text-[13.5px] leading-relaxed text-white/75">
          {children}
        </div>

        {pied && <footer className="flex justify-end gap-2 border-t border-white/10 p-4">{pied}</footer>}
      </div>
    </dialog>
  );
}
