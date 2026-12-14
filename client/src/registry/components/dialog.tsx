/*
 * @id     cmscore.registry_components_dialog
 * @do     dialog
 * @role   donnee
 * @layer  ui
 * @human  client — module « dialog ».
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Fenêtre modale, bâtie sur `<dialog>`.
 *
 * L'élément natif règle gratuitement ce que les implémentations maison ratent
 * presque toujours :
 *
 *   • le **piège de focus** — la tabulation ne sort pas de la modale ;
 *   • le **calque supérieur** — la modale passe au-dessus de tout, sans
 *     surenchère de `z-index` ni portail ;
 *   • **Échap** ferme, sans écouteur à écrire ;
 *   • le reste de la page devient inerte pour les technologies d'assistance.
 *
 * Ce qu'il faut encore faire soi-même : bloquer le défilement du fond, et
 * fermer au clic sur le voile — `::backdrop` ne reçoit pas les clics, on teste
 * donc si le point cliqué tombe hors du cadre.
 */
export function Dialog({
  ouvert,
  onClose,
  titre,
  description,
  children,
  pied,
  className,
}: {
  ouvert: boolean;
  onClose: () => void;
  titre: string;
  description?: string;
  children?: ReactNode;
  /** Zone d'actions, en bas. */
  pied?: ReactNode;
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
    document.body.style.overflow = ouvert ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [ouvert]);

  return (
    <dialog
      ref={ref}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => {
        // Le clic sur le voile arrive sur le <dialog> lui-même : on ne ferme
        // que si le point est hors du rectangle du cadre.
        const r = e.currentTarget.getBoundingClientRect();
        const dehors = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
        if (dehors) onClose();
      }}
      aria-labelledby="dialog-titre"
      aria-describedby={description ? 'dialog-desc' : undefined}
      className={cn(
        'm-auto w-[min(32rem,calc(100vw-2rem))] rounded-2xl border border-white/12 bg-[#0d0f1a] p-0 text-white',
        'backdrop:bg-black/70 backdrop:backdrop-blur-sm',
        'open:animate-in open:fade-in open:zoom-in-95',
        className,
      )}
    >
      <div className="flex items-start gap-4 border-b border-white/10 px-5 py-4">
        <div className="min-w-0 flex-1">
          <h2 id="dialog-titre" className="text-[16px] font-semibold">{titre}</h2>
          {description && <p id="dialog-desc" className="mt-1 text-[13px] text-white/55">{description}</p>}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="grid size-9 shrink-0 place-items-center rounded-lg text-white/50 transition-colors hover:bg-white/10 hover:text-white"
        >
          <X className="size-4" />
        </button>
      </div>

      {children && <div className="px-5 py-4 text-[14px] leading-relaxed text-white/75">{children}</div>}
      {pied && <div className="flex flex-wrap justify-end gap-2 border-t border-white/10 px-5 py-4">{pied}</div>}
    </dialog>
  );
}
