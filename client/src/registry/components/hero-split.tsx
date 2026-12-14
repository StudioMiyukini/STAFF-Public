/*
 * @id     cmscore.registry_components_hero_split
 * @do     hero_split
 * @role   donnee
 * @layer  ui
 * @human  client — module « hero-split ».
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * En-tête de page produit, en deux colonnes.
 *
 * Le motif des pages d'accueil d'éditeurs : promesse à gauche, aperçu du produit
 * à droite, empilé sur téléphone. Trois décisions qui décident de sa tenue.
 *
 * **La colonne d'aperçu passe DESSOUS sur téléphone, pas au-dessus.** Une image
 * de produit avant le titre repousse la promesse hors de l'écran, et c'est la
 * promesse qui décide si l'on descend.
 *
 * **`text-wrap: balance` sur le titre.** Sans lui, un titre de trois lignes finit
 * régulièrement par un mot seul sur la dernière — le défaut le plus visible
 * d'un grand titre, et le moins cher à corriger.
 *
 * **Le titre a une taille fluide, pas trois points de rupture.** `clamp` suit la
 * largeur en continu ; des paliers laissent toujours une fenêtre où le titre est
 * trop gros ou trop petit.
 */

export function HeroSplit({
  surtitre,
  titre,
  description,
  actions,
  apercu,
  preuve,
  inverse = false,
  className,
}: {
  /** Petite ligne au-dessus du titre : rubrique, version, nouveauté. */
  surtitre?: ReactNode;
  titre: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  /** Le visuel : capture, console, tableau de bord. */
  apercu?: ReactNode;
  /** Sous les actions : logos, note, nombre de clients. */
  preuve?: ReactNode;
  /** Met l'aperçu à gauche sur grand écran. Sans effet sur téléphone. */
  inverse?: boolean;
  className?: string;
}) {
  return (
    <section className={cn('px-4 py-14 sm:py-20', className)}>
      <div className="mx-auto grid max-w-6xl items-center gap-10 lg:grid-cols-2 lg:gap-14">
        <div className={cn('min-w-0', inverse && 'lg:order-2')}>
          {surtitre && (
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-[color:var(--st-filet,rgba(255,255,255,.12))] bg-[color:var(--st-voile,rgba(255,255,255,.04))] px-3 py-1.5 text-[12.5px] text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]">
              {surtitre}
            </p>
          )}

          <h1
            className="text-[clamp(2.1rem,6vw,3.6rem)] font-extrabold leading-[1.06] tracking-tight text-[color:var(--st-ink,#fff)]"
            style={{ textWrap: 'balance' }}
          >
            {titre}
          </h1>

          {description && (
            <p className="mt-5 max-w-[52ch] text-[15px] leading-relaxed text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]">{description}</p>
          )}

          {actions && <div className="mt-7 flex flex-wrap gap-3">{actions}</div>}
          {preuve && <div className="mt-8 border-t border-[color:var(--st-filet,rgba(255,255,255,.12))] pt-6">{preuve}</div>}
        </div>

        {/* Dessous sur telephone : la promesse passe avant le visuel. */}
        {apercu && (
          <div className={cn('min-w-0', inverse && 'lg:order-1')}>
            {apercu}
          </div>
        )}
      </div>
    </section>
  );
}
