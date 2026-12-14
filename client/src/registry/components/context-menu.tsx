/*
 * @id     cmscore.registry_components_context_menu
 * @do     definir_types_entree_menu
 * @role   donnee
 * @layer  ui
 * @human  client — module « context-menu ».
 */
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Menu contextuel.
 *
 * Le point qui décide de tout : un menu au clic droit **ne doit pas être le
 * seul chemin**. Le clic droit n'existe ni au doigt, ni au clavier, et sur
 * certaines configurations d'accessibilité il est intercepté. Le composant
 * répond donc aussi à la **touche Menu** et à Maj+F10, les deux raccourcis
 * système attendus — et l'appelant garde la liberté d'exposer les mêmes actions
 * ailleurs.
 *
 * Le placement se corrige après la pose : un menu ouvert près du bord droit
 * sortirait de l'écran. On le mesure, on le rentre.
 *
 * Le clavier suit le motif de menu : flèches pour parcourir, Origine et Fin aux
 * extrémités, Échap pour fermer, et le focus revient à la zone.
 */

export interface EntreeMenu {
  cle: string;
  libelle: string;
  icone?: ReactNode;
  raccourci?: string;
  destructive?: boolean;
  desactive?: boolean;
  onExecuter: () => void;
}

export function ContextMenu({
  entrees,
  children,
  className,
}: {
  entrees: EntreeMenu[];
  children: ReactNode;
  className?: string;
}) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [i, setI] = useState(0);
  const menu = useRef<HTMLDivElement>(null);
  const zone = useRef<HTMLDivElement>(null);

  const utilisables = entrees.filter((e) => !e.desactive);

  const ouvrir = (x: number, y: number) => { setPos({ x, y }); setI(0); };
  const fermer = () => { setPos(null); zone.current?.focus(); };

  // Rentrer le menu dans l'ecran : mesure apres la pose, jamais avant.
  useEffect(() => {
    if (!pos || !menu.current) return;
    const r = menu.current.getBoundingClientRect();
    const dx = Math.max(0, r.right - window.innerWidth + 8);
    const dy = Math.max(0, r.bottom - window.innerHeight + 8);
    if (dx || dy) setPos({ x: pos.x - dx, y: pos.y - dy });
  }, [pos]);

  // Le menu prend le focus a l'ouverture, sinon les fleches ne l'atteignent pas.
  useEffect(() => {
    if (pos) menu.current?.focus();
  }, [pos !== null]);

  useEffect(() => {
    if (!pos) return;
    const dehors = (e: MouseEvent) => { if (!menu.current?.contains(e.target as Node)) setPos(null); };
    document.addEventListener('mousedown', dehors, true);
    window.addEventListener('resize', () => setPos(null), { once: true });
    return () => document.removeEventListener('mousedown', dehors, true);
  }, [pos]);

  return (
    <div
      ref={zone}
      tabIndex={0}
      onContextMenu={(e) => { e.preventDefault(); ouvrir(e.clientX, e.clientY); }}
      onKeyDown={(e) => {
        // Les deux raccourcis systeme du menu contextuel.
        if (e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) {
          e.preventDefault();
          const r = e.currentTarget.getBoundingClientRect();
          ouvrir(r.left + 12, r.top + 12);
        }
      }}
      className={cn('rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400', className)}
    >
      {children}

      {pos && (
        <div
          ref={menu}
          role="menu"
          aria-label="Actions"
          tabIndex={-1}
          style={{ left: pos.x, top: pos.y }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setI((n) => (n + 1) % utilisables.length); }
            if (e.key === 'ArrowUp') { e.preventDefault(); setI((n) => (n - 1 + utilisables.length) % utilisables.length); }
            if (e.key === 'Home') { e.preventDefault(); setI(0); }
            if (e.key === 'End') { e.preventDefault(); setI(utilisables.length - 1); }
            if (e.key === 'Escape') { e.preventDefault(); fermer(); }
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              const c = utilisables[i];
              if (c) { c.onExecuter(); fermer(); }
            }
          }}
          className="fixed z-50 min-w-52 rounded-xl border border-white/12 bg-[#0d0e17] p-1 shadow-2xl"
        >
          {entrees.map((e) => {
            const n = utilisables.indexOf(e);
            return (
              <button
                key={e.cle}
                type="button"
                role="menuitem"
                disabled={e.desactive}
                tabIndex={-1}
                data-actif={n === i}
                onMouseEnter={() => n >= 0 && setI(n)}
                onClick={() => { e.onExecuter(); fermer(); }}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-[13px]',
                  'disabled:cursor-not-allowed disabled:opacity-35',
                  n === i && !e.desactive && 'bg-white/10',
                  e.destructive ? 'text-red-300' : 'text-white/80',
                )}
              >
                {e.icone && <span className="shrink-0 opacity-70">{e.icone}</span>}
                <span className="min-w-0 flex-1 truncate">{e.libelle}</span>
                {e.raccourci && <kbd className="shrink-0 font-mono text-[11px] text-white/30">{e.raccourci}</kbd>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
