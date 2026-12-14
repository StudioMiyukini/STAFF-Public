/*
 * @id     cmscore.registry_components_feature_steps
 * @do     definir_types_etape
 * @role   donnee
 * @layer  ui
 * @human  client — module « feature-steps ».
 */
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Étapes liées au défilement, avec visuel collant.
 *
 * Le motif des pages d'éditeurs qui expliquent un produit en trois temps : le
 * texte défile, le visuel reste et change. Deux points le rendent honnête.
 *
 * **Un observateur d'intersection, pas un écouteur de défilement.** L'écouteur
 * se déclenche à chaque pixel et impose un calcul de position à chaque image ;
 * l'observateur ne réveille le code qu'au franchissement d'un seuil. La
 * différence se voit sur téléphone.
 *
 * **La colonne collante disparaît sous 1024 px.** Un visuel figé dans un écran
 * de six cents pixels de haut mange toute la page et le texte défile dans une
 * fente. En dessous, chaque étape reprend son visuel juste au-dessus d'elle —
 * ce qui reste lisible et n'exige aucun défilement particulier.
 *
 * L'état courant est aussi rendu **hors défilement** : une liste d'étapes
 * numérotées reste compréhensible sans mouvement, y compris à l'impression et
 * sous `prefers-reduced-motion`.
 */

export interface Etape {
  cle: string;
  titre: string;
  description: ReactNode;
  visuel: ReactNode;
}

export function FeatureSteps({
  etapes,
  className,
}: {
  etapes: Etape[];
  className?: string;
}) {
  const [actif, setActif] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    // Le seuil vise le tiers median de l'ecran : l'etape devient active quand
    // elle occupe la zone de lecture, pas quand elle effleure le bord.
    const io = new IntersectionObserver(
      (entrees) => {
        const vue = entrees.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (!vue) return;
        const i = refs.current.findIndex((n) => n === vue.target);
        if (i >= 0) setActif(i);
      },
      { rootMargin: '-35% 0px -45% 0px', threshold: [0, 0.5, 1] },
    );
    refs.current.forEach((n) => n && io.observe(n));
    return () => io.disconnect();
  }, [etapes.length]);

  return (
    <div className={cn('mx-auto grid max-w-6xl gap-10 px-4 lg:grid-cols-2 lg:gap-16', className)}>
      <div>
        {etapes.map((e, i) => (
          <div
            key={e.cle}
            ref={(n) => { refs.current[i] = n; }}
            className="border-l-2 py-10 pl-6 transition-colors duration-300 motion-reduce:transition-none"
            style={{ borderColor: i === actif ? 'var(--st-accent, #8b5cf6)' : 'var(--st-filet, rgba(255,255,255,.10))' }}
          >
            <p className="mb-2 font-mono text-[12px] tabular-nums text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">
              {String(i + 1).padStart(2, '0')} / {String(etapes.length).padStart(2, '0')}
            </p>
            <h3 className={cn('text-[19px] font-semibold transition-colors', i === actif ? 'text-[color:var(--st-ink,#fff)]' : 'text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]')}>
              {e.titre}
            </h3>
            <div className="mt-3 max-w-[46ch] text-[14px] leading-relaxed text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]">{e.description}</div>

            {/* Sous 1024 px, chaque etape porte son propre visuel. */}
            <div className="mt-5 lg:hidden">{e.visuel}</div>
          </div>
        ))}
      </div>

      <div className="hidden lg:block">
        <div className="sticky top-24">
          {etapes.map((e, i) => (
            <div
              key={e.cle}
              aria-hidden={i !== actif}
              className={cn(
                'transition-opacity duration-300 motion-reduce:transition-none',
                i === actif ? 'opacity-100' : 'pointer-events-none absolute inset-0 opacity-0',
              )}
            >
              {e.visuel}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
