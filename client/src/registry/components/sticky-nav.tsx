/*
 * @id     cmscore.registry_components_sticky_nav
 * @do     definir_types_lien_nav
 * @role   donnee
 * @layer  ui
 * @human  client — module « sticky-nav ».
 */
import { useEffect, useState, type ReactNode } from 'react';
import { Menu, X } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface LienNav {
  libelle: string;
  href: string;
  actif?: boolean;
}

/**
 * Barre de navigation collante, pensée pour le pouce avant l'écran large.
 *
 * Le défaut qu'elle corrige est banal et fatal : au-delà de cinq entrées, une
 * rangée horizontale déborde sur téléphone, et le dernier lien passe sous le
 * bord de l'écran — présent dans le DOM, invisible et incliquable. Sous 768 px,
 * les liens vivent donc dans un tiroir, en cibles de 48 px.
 *
 * La barre se COMPACTE au défilement au lieu de disparaître : sur un site
 * vitrine, le retour à l'accueil doit rester atteignable sans remonter la page.
 */
export function StickyNav({
  marque,
  liens,
  actions,
  className,
}: {
  /** Logo ou nom, à gauche. */
  marque: ReactNode;
  liens: LienNav[];
  /** Boutons de droite (panier, thème…), visibles à toutes les tailles. */
  actions?: ReactNode;
  className?: string;
}) {
  const [ouvert, setOuvert] = useState(false);
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const onScroll = () => setCompact(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Le défilement de la page est bloqué derrière le tiroir : sans cela, elle
  // glisse dessous et on perd sa position en refermant.
  useEffect(() => {
    document.body.style.overflow = ouvert ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [ouvert]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => { if (e.key === 'Escape') setOuvert(false); };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, []);

  return (
    <>
      <header
        className={cn(
          'sticky top-0 z-50 border-b border-white/10 backdrop-blur-xl transition-all duration-300',
          compact ? 'bg-black/70 shadow-lg' : 'bg-black/40',
          className,
        )}
      >
        <div className={cn('mx-auto flex max-w-6xl items-center gap-3 px-4 transition-all duration-300', compact ? 'h-12' : 'h-14')}>
          <div className="flex shrink-0 items-center gap-2">{marque}</div>

          <nav className="ml-auto hidden items-center gap-1 md:flex">
            {liens.map((l) => (
              <a
                key={l.href}
                href={l.href}
                className={cn(
                  'rounded-lg px-3 py-1.5 text-sm text-white/60 transition-colors hover:bg-white/10 hover:text-white',
                  l.actif && 'bg-white/10 font-medium text-white',
                )}
              >
                {l.libelle}
              </a>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1 md:ml-2">
            {actions}
            <button
              type="button"
              onClick={() => setOuvert(true)}
              aria-label="Ouvrir le menu"
              aria-expanded={ouvert}
              className="grid size-9 place-items-center rounded-lg text-white transition-colors hover:bg-white/10 md:hidden"
            >
              <Menu className="size-5" />
            </button>
          </div>
        </div>
      </header>

      <div className={cn('fixed inset-0 z-[60] md:hidden', ouvert ? 'pointer-events-auto' : 'pointer-events-none')} aria-hidden={!ouvert}>
        <div
          onClick={() => setOuvert(false)}
          className={cn('absolute inset-0 bg-black/60 backdrop-blur-sm transition-opacity duration-300', ouvert ? 'opacity-100' : 'opacity-0')}
        />
        <nav
          aria-label="Menu principal"
          className={cn(
            'absolute inset-y-0 right-0 flex w-[min(20rem,85vw)] flex-col border-l border-white/10 bg-neutral-950 shadow-2xl transition-transform duration-300 ease-out',
            ouvert ? 'translate-x-0' : 'translate-x-full',
          )}
        >
          <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
            <span className="text-sm font-semibold text-white">Navigation</span>
            <button
              type="button"
              onClick={() => setOuvert(false)}
              aria-label="Fermer le menu"
              className="grid size-9 place-items-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white"
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-3">
            {liens.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setOuvert(false)}
                className={cn(
                  'flex min-h-12 items-center rounded-xl px-4 text-[15px] text-white/70 transition-colors active:bg-white/10',
                  l.actif && 'bg-white/10 font-medium text-white',
                )}
              >
                {l.libelle}
              </a>
            ))}
          </div>
        </nav>
      </div>
    </>
  );
}
