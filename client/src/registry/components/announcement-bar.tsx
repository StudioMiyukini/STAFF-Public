/*
 * @id     cmscore.registry_components_announcement_bar
 * @do     announcement_bar
 * @role   donnee
 * @layer  ui
 * @human  client — module « announcement-bar ».
 */
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Bandeau d'annonce, refermable.
 *
 * La barre en haut de page — nouvelle version, maintenance, promotion. Le
 * composant est simple ; ce qui compte est ce qu'il refuse de faire.
 *
 * **Le refus est retenu, par annonce.** Fermer un bandeau et le revoir au
 * rechargement est la façon la plus rapide de faire fuir un lecteur. La clé
 * inclut donc l'identifiant de l'annonce : une *nouvelle* annonce réapparaît,
 * l'ancienne non.
 *
 * **Il part fermé et s'ouvre après vérification.** L'inverse produirait un
 * bandeau visible une fraction de seconde chez qui l'a déjà refusé.
 *
 * **Ce n'est pas une alerte.** Pas de `role="alert"` : le bandeau n'interrompt
 * pas la lecture en cours. Un vrai message urgent doit passer par autre chose —
 * une annonce d'urgence pour une promotion, c'est du bruit.
 *
 * **Il pousse la page, il ne la recouvre pas.** Un bandeau en `position: fixed`
 * masque le contenu du haut et casse les ancres.
 */

export function AnnouncementBar({
  id,
  children,
  action,
  ton = 'neutre',
  refermable = true,
  className,
}: {
  /** Identifiant de CETTE annonce. Le changer la fait réapparaître. */
  id: string;
  children: ReactNode;
  action?: ReactNode;
  ton?: 'neutre' | 'accent' | 'alerte';
  refermable?: boolean;
  className?: string;
}) {
  // Ferme au depart : evite le clignotement chez qui l'a deja refusee.
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      setVisible(localStorage.getItem(`st-annonce-${id}`) !== 'ferme');
    } catch {
      setVisible(true); // navigation privée : on montre, sans mémoire
    }
  }, [id]);

  if (!visible) return null;

  const tons = {
    neutre: 'bg-[color:var(--st-voile,rgba(255,255,255,.04))] text-[color:var(--st-ink-doux,rgba(255,255,255,.62))] border-[color:var(--st-filet,rgba(255,255,255,.12))]',
    accent: 'bg-violet-500/15 text-violet-100 border-violet-400/25',
    alerte: 'bg-amber-500/12 text-amber-100 border-amber-400/25',
  } as const;

  return (
    <div className={cn('border-b px-4 py-2.5', tons[ton], className)}>
      <div className="mx-auto flex max-w-6xl items-center gap-3">
        <p className="min-w-0 flex-1 text-center text-[13px] leading-snug">
          {children}
          {action && <span className="ml-2 inline-block">{action}</span>}
        </p>

        {refermable && (
          <button
            type="button"
            aria-label="Fermer l’annonce"
            onClick={() => {
              setVisible(false);
              try { localStorage.setItem(`st-annonce-${id}`, 'ferme'); } catch { /* navigation privée */ }
            }}
            className="grid size-7 shrink-0 place-items-center rounded-lg text-current opacity-55 transition-opacity hover:bg-[color:var(--st-voile,rgba(255,255,255,.04))] hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-current"
          >
            <X className="size-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
