/*
 * @id     cmscore.registry_components_split_pane
 * @do     split_pane
 * @role   donnee
 * @layer  ui
 * @human  client — module « split-pane ».
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Deux volets, un séparateur déplaçable.
 *
 * Le séparateur est un `role="separator"` avec `aria-valuenow` : c'est ce qui le
 * rend **manœuvrable au clavier**. Un simple `div` avec des gestionnaires de
 * souris est invisible et inutilisable sans souris — le défaut standard de ce
 * composant.
 *
 * Deux détails de mise en œuvre décident du confort du glissement.
 *
 * `setPointerCapture` : sans lui, sortir de la poignée d'un pixel pendant le
 * glissement interrompt le suivi. Avec, l'élément garde le pointeur jusqu'au
 * relâchement, même si le curseur passe hors de la fenêtre.
 *
 * `user-select: none` sur le corps pendant le glissement : sinon le navigateur
 * sélectionne le texte des deux volets et l'affichage se remplit de bleu.
 */

export function SplitPane({
  gauche,
  droite,
  defaut = 50,
  min = 20,
  max = 80,
  libelle = 'Redimensionner les volets',
  className,
}: {
  gauche: ReactNode;
  droite: ReactNode;
  /** Largeur du volet gauche, en pourcentage. */
  defaut?: number;
  min?: number;
  max?: number;
  libelle?: string;
  className?: string;
}) {
  const [part, setPart] = useState(defaut);
  const cadre = useRef<HTMLDivElement>(null);
  const [glisse, setGlisse] = useState(false);

  const borner = useCallback((v: number) => Math.min(max, Math.max(min, v)), [min, max]);

  useEffect(() => {
    if (!glisse) return;
    const avant = document.body.style.userSelect;
    document.body.style.userSelect = 'none';
    return () => { document.body.style.userSelect = avant; };
  }, [glisse]);

  return (
    <div ref={cadre} className={cn('flex h-full w-full overflow-hidden', className)}>
      <div style={{ width: `${part}%` }} className="min-w-0 overflow-auto">{gauche}</div>

      <div
        role="separator"
        aria-orientation="vertical"
        aria-label={libelle}
        aria-valuenow={Math.round(part)}
        aria-valuemin={min}
        aria-valuemax={max}
        tabIndex={0}
        onPointerDown={(e) => {
          // Sans capture, un pixel hors de la poignee coupe le suivi.
          e.currentTarget.setPointerCapture(e.pointerId);
          setGlisse(true);
        }}
        onPointerMove={(e) => {
          if (!glisse || !cadre.current) return;
          const r = cadre.current.getBoundingClientRect();
          setPart(borner(((e.clientX - r.left) / r.width) * 100));
        }}
        onPointerUp={(e) => {
          e.currentTarget.releasePointerCapture(e.pointerId);
          setGlisse(false);
        }}
        onKeyDown={(e) => {
          const pas = e.shiftKey ? 10 : 2;
          if (e.key === 'ArrowLeft') { e.preventDefault(); setPart((p) => borner(p - pas)); }
          if (e.key === 'ArrowRight') { e.preventDefault(); setPart((p) => borner(p + pas)); }
          if (e.key === 'Home') { e.preventDefault(); setPart(min); }
          if (e.key === 'End') { e.preventDefault(); setPart(max); }
          if (e.key === 'Enter') { e.preventDefault(); setPart(defaut); }
        }}
        className={cn(
          'group relative w-1.5 shrink-0 cursor-col-resize touch-none bg-white/8 transition-colors',
          'hover:bg-violet-500/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400',
          glisse && 'bg-violet-500/60',
        )}
      >
        {/* Cible tactile elargie, sans elargir le trait visible. */}
        <span aria-hidden className="absolute inset-y-0 -left-2 -right-2" />
      </div>

      <div className="min-w-0 flex-1 overflow-auto">{droite}</div>
    </div>
  );
}
