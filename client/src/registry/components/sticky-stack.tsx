/*
 * @id     cmscore.registry_components_sticky_stack
 * @do     definir_types_carte_empilee
 * @role   donnee
 * @layer  ui
 * @human  client — module « sticky-stack ».
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Cartes qui s'empilent au défilement.
 *
 * Chaque carte se colle en haut, la suivante glisse par-dessus. L'effet est
 * partout depuis quelques années — et il tient **entièrement en CSS**, sans une
 * ligne de JavaScript, ce que beaucoup d'implémentations ignorent en câblant un
 * écouteur de défilement.
 *
 * La recette : chaque carte est `position: sticky` avec un `top` **croissant**
 * de quelques pixels par rang. C'est ce décalage qui laisse dépasser le bord de
 * celles du dessous, et donne la pile plutôt qu'un simple recouvrement.
 *
 * Le piège : le conteneur ne doit avoir **aucun `overflow`** autre que
 * `visible`. Un `overflow: hidden` sur un ancêtre — posé le plus souvent pour
 * arrondir des coins — annule silencieusement tout `sticky` à l'intérieur. C'est
 * la première chose à vérifier quand « ça ne colle pas ».
 *
 * L'accessibilité est gratuite ici : les cartes restent dans l'ordre du
 * document, rien n'est déplacé, et sans défilement on obtient une liste
 * ordinaire.
 */

export interface CarteEmpilee {
  cle: string;
  contenu: ReactNode;
}

export function StickyStack({
  cartes,
  hauteur = 320,
  decalage = 18,
  depart = 96,
  className,
}: {
  cartes: CarteEmpilee[];
  /** Hauteur de chaque carte, en px. */
  hauteur?: number;
  /** Décalage vertical entre deux cartes empilées, en px. */
  decalage?: number;
  /** Distance au haut de l'écran de la première carte, en px. */
  depart?: number;
  className?: string;
}) {
  return (
    // Aucun overflow ici : un `overflow: hidden` annulerait tous les sticky.
    <div className={cn('relative', className)}>
      {cartes.map((c, i) => (
        <div
          key={c.cle}
          className="sticky"
          style={{
            top: depart + i * decalage,
            // La marge cree la distance de defilement entre deux collages.
            marginBottom: i === cartes.length - 1 ? 0 : hauteur * 0.35,
            zIndex: i + 1,
          }}
        >
          <div
            style={{ minHeight: hauteur }}
            className="overflow-hidden rounded-2xl border border-white/12 bg-[#0d0e17] shadow-[0_-8px_30px_rgba(0,0,0,.45)]"
          >
            {c.contenu}
          </div>
        </div>
      ))}
    </div>
  );
}
