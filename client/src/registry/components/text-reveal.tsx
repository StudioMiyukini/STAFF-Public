/*
 * @id     cmscore.registry_components_text_reveal
 * @do     text_reveal
 * @role   donnee
 * @layer  ui
 * @human  client — module « text-reveal ».
 */
import { Fragment, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Révélation de texte, mot à mot.
 *
 * Le titre dont les mots apparaissent à l'entrée dans l'écran. Le motif est
 * partout ; il est aussi le plus souvent mal fait.
 *
 * **Le texte reste UN texte.** Il est découpé en `<span>` par mot, mais la
 * chaîne d'origine reste dans le flux : la sélection, le copier-coller et la
 * recherche du navigateur fonctionnent. Les versions qui découpent lettre par
 * lettre produisent un texte que l'on ne peut ni copier ni lire correctement à
 * voix haute — chaque lettre y devient un fragment.
 *
 * **Il part visible, puis se cache.** L'état initial est « révélé » ; le
 * masquage n'a lieu qu'une fois le composant monté. Sans cette précaution, le
 * texte est invisible tant que JavaScript n'a pas tourné — et le reste
 * définitivement s'il ne tourne jamais.
 *
 * **Le décalage est plafonné.** Un retard de 60 ms par mot sur une phrase de
 * trente mots, c'est deux secondes avant le dernier. Le plafond garde l'effet
 * court quelle que soit la longueur.
 */

export function TextReveal({
  texte,
  decalage = 55,
  dureeMax = 900,
  once = true,
  className,
}: {
  texte: string;
  /** Retard entre deux mots, en ms. */
  decalage?: number;
  /** Durée totale maximale de l'échelonnement, en ms. */
  dureeMax?: number;
  /** Ne joue qu'une fois. Rejouer à chaque passage fatigue vite. */
  once?: boolean;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  // Visible au depart : si le script ne tourne pas, le texte reste lisible.
  const [revele, setRevele] = useState(true);
  const [pret, setPret] = useState(false);

  useEffect(() => {
    // On ne masque qu'apres le montage, et jamais sous mouvement reduit.
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setPret(true); return; }
    setRevele(false);
    setPret(true);

    const n = ref.current;
    if (!n) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e?.isIntersecting) {
          setRevele(true);
          if (once) io.disconnect();
        } else if (!once) {
          setRevele(false);
        }
      },
      { threshold: 0.25 },
    );
    io.observe(n);
    return () => io.disconnect();
  }, [once]);

  const mots = texte.split(' ');
  const pas = Math.min(decalage, mots.length > 1 ? dureeMax / (mots.length - 1) : decalage);

  return (
    <>
      <TextRevealStyles />
      <span ref={ref} className={cn('st-revele', className)} data-vu={revele}>
        {/* La chaine complete reste dans le flux accessible. */}
        <span className="sr-only">{texte}</span>
        <span aria-hidden>
          {mots.map((m, i) => (
            <Fragment key={`${m}-${i}`}>
              <span className="st-revele-mot" style={{ transitionDelay: pret ? `${i * pas}ms` : '0ms' }}>
                {m}
              </span>
              {/* L'espace vit ENTRE les spans, jamais dedans : un espace en fin
                  d'element `inline-block` est supprime, et les mots se collent. */}
              {i < mots.length - 1 ? ' ' : null}
            </Fragment>
          ))}
        </span>
      </span>
    </>
  );
}

export function TextRevealStyles() {
  useStyles('operateur-revele', `
.st-revele-mot {
  display: inline-block;
  transition: opacity .5s ease, translate .5s cubic-bezier(.2,.8,.2,1), filter .5s ease;
}
.st-revele[data-vu="false"] .st-revele-mot {
  opacity: 0; translate: 0 .5em; filter: blur(4px);
}
.st-revele[data-vu="true"] .st-revele-mot {
  opacity: 1; translate: 0 0; filter: blur(0);
}
@media (prefers-reduced-motion: reduce) {
  .st-revele-mot { transition: none; opacity: 1 !important; translate: none !important; filter: none !important; }
}
`);
  return null;
}
