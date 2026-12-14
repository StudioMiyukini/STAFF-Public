/*
 * @id     cmscore.registry_components_logo_wall
 * @do     definir_types_logo
 * @role   donnee
 * @layer  ui
 * @human  client — module « logo-wall ».
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Mur de logos.
 *
 * La rangée de clients ou de technologies. Deux pièges, tous deux fréquents.
 *
 * **Le gris désaturé qui se colore au survol.** C'est joli et c'est un piège : au
 * doigt il n'y a pas de survol, donc la moitié des visiteurs ne voit jamais que
 * des logos ternes. Ici la désaturation est **une option, atténuée** — jamais
 * totale — et le repos reste lisible.
 *
 * **Les logos n'ont pas la même masse visuelle.** Un mot long et un monogramme
 * carré n'occupent pas la même surface à hauteur égale. On contraint donc une
 * *boîte* commune et l'on centre dedans, plutôt que d'imposer une largeur — ce
 * qui écraserait les uns et gonflerait les autres.
 *
 * Sans lien, un logo n'est pas un bouton : la liste reste une liste.
 */

export interface Logo {
  cle: string;
  /** Un texte, un SVG en ligne, ce que vous voulez. */
  contenu: ReactNode;
  nom: string;
  href?: string;
}

export function LogoWall({
  logos,
  titre,
  attenue = true,
  hauteur = 34,
  className,
}: {
  logos: Logo[];
  titre?: ReactNode;
  /** Atténue au repos et rend au survol. Jamais jusqu'au gris total. */
  attenue?: boolean;
  hauteur?: number;
  className?: string;
}) {
  return (
    <section className={cn('px-4 py-10', className)}>
      {titre && (
        <p className="mb-8 text-center text-[12.5px] uppercase tracking-[0.2em] text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">{titre}</p>
      )}

      <ul className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-x-10 gap-y-8">
        {logos.map((l) => {
          const contenu = (
            <span
              // Boite commune, contenu centre : les masses visuelles s'egalisent
              // sans qu'on deforme quoi que ce soit.
              style={{ height: hauteur }}
              className={cn(
                'grid min-w-[7rem] place-items-center px-2 text-[15px] font-semibold tracking-tight text-[color:var(--st-ink,#fff)] transition-[opacity,filter] duration-200 motion-reduce:transition-none',
                attenue && 'opacity-55 grayscale-[.6] hover:opacity-100 hover:grayscale-0 focus-visible:opacity-100 focus-visible:grayscale-0',
              )}
            >
              {l.contenu}
            </span>
          );

          return (
            <li key={l.cle}>
              {l.href ? (
                <a
                  href={l.href}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={l.nom}
                  className="block rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-400"
                >
                  {contenu}
                </a>
              ) : (
                <span role="img" aria-label={l.nom}>{contenu}</span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
