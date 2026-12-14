/*
 * @id     cmscore.registry_components_glitch_kit
 * @do     glitch_styles
 * @role   donnee
 * @layer  ui
 * @human  client — module « glitch-kit ».
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Kit parasite — dédoublement chromatique, tranches décalées, balayage.
 *
 * ---------------------------------------------------------------------------
 * La recette : deux copies, deux teintes, aucun filtre
 * ---------------------------------------------------------------------------
 * Le dédoublement se fait avec deux pseudo-éléments portant le **même texte**,
 * décalés de un ou deux pixels et teintés cyan et magenta. On n'a besoin ni de
 * `filter`, ni de canevas, ni d'image : la séparation des couches de couleur
 * d'un écran fatigué, c'est littéralement deux copies mal alignées.
 *
 * Le texte réel reste au-dessus, dans sa couleur normale. C'est important : ce
 * qu'on lit n'est jamais une des copies décalées, donc la lisibilité ne dépend
 * pas de l'effet.
 *
 * Les tranches viennent d'un `clip-path: inset()` animé **en paliers**. Une
 * interpolation continue donnerait un glissement ; ce sont les sauts qui font
 * le parasite.
 *
 * ---------------------------------------------------------------------------
 * Pourquoi tout est en option, et pourquoi c'est le point important
 * ---------------------------------------------------------------------------
 * Un dédoublement chromatique fixe est décoratif. **Animé**, c'est un
 * clignotement à fort contraste, exactement ce que les critères
 * d'accessibilité limitent à trois par seconde pour cause de risque de crise —
 * et une source de gêne pour qui souffre de migraine ou de troubles
 * vestibulaires.
 *
 * D'où trois décisions :
 *
 *   • `anime` est **faux par défaut**. Sans demande explicite, l'effet est
 *     statique : le décalage est là, il ne bouge pas ;
 *   • quand il est demandé, le cycle est long et les sauts brefs — on reste
 *     très loin de trois par seconde ;
 *   • `prefers-reduced-motion` fige tout, en gardant le décalage visible.
 *
 * Et une règle d'usage : à réserver aux titres et aux étiquettes. Sur un
 * paragraphe, le dédoublement double les contours de chaque lettre et ruine la
 * lecture.
 */

export function GlitchStyles() {
  useStyles('operateur-parasite', `
.gl {
  position: relative;
  display: inline-block;
  --gl-a: #35e0ff;
  --gl-b: #ff3d7f;
  --gl-d: 2px;
}
.gl::before, .gl::after {
  content: attr(data-texte);
  position: absolute; inset: 0;
  pointer-events: none;
}
.gl::before { color: var(--gl-a); translate: calc(var(--gl-d) * -1) 0; }
.gl::after  { color: var(--gl-b); translate: var(--gl-d) 0; }
.gl > span { position: relative; }

/* Les paliers font le parasite ; une interpolation continue ferait un
   glissement. Cycle long, sauts brefs : loin des trois par seconde. */
.gl-anime::before { animation: gl-tranche-a 5.5s steps(1, end) infinite; }
.gl-anime::after  { animation: gl-tranche-b 7.3s steps(1, end) infinite; }
@keyframes gl-tranche-a {
  0%, 88%, 100% { clip-path: inset(0 0 0 0); translate: calc(var(--gl-d) * -1) 0; }
  90% { clip-path: inset(18% 0 62% 0); translate: -6px 0; }
  93% { clip-path: inset(70% 0 12% 0); translate: 4px 0; }
}
@keyframes gl-tranche-b {
  0%, 92%, 100% { clip-path: inset(0 0 0 0); translate: var(--gl-d) 0; }
  94% { clip-path: inset(44% 0 34% 0); translate: 7px 0; }
  97% { clip-path: inset(8% 0 78% 0); translate: -5px 0; }
}

/* Le balayage : une bande claire qui descend, et rien d'autre. */
.gl-balayage { position: relative; overflow: hidden; }
.gl-balayage::after {
  content: ""; position: absolute; left: 0; right: 0; height: 28%;
  background: linear-gradient(180deg, transparent, rgba(255,255,255,.13), transparent);
  animation: gl-descend 4.2s linear infinite;
  pointer-events: none;
}
@keyframes gl-descend { from { top: -30%; } to { top: 100%; } }

.gl-tranches { position: relative; overflow: hidden; }
.gl-tranches::before {
  content: ""; position: absolute; inset: 0; pointer-events: none;
  background: repeating-linear-gradient(180deg,
    rgba(0,0,0,.16) 0 1px, transparent 1px 3px);
}

@media (prefers-reduced-motion: reduce) {
  .gl-anime::before, .gl-anime::after { animation: none; }
  .gl-balayage::after { animation: none; opacity: .5; top: 40%; }
}
`);
  return null;
}

/* -------------------------------------------------------------------------- */

/**
 * Texte dédoublé.
 *
 * Le texte passe par `data-texte` **et** par un enfant réel. Les pseudo-éléments
 * dessinent les copies décalées ; l'enfant porte le texte que lit un lecteur
 * d'écran et que sélectionne la souris. Un effet qui reposerait uniquement sur
 * `content: attr()` produirait un texte que personne ne peut copier.
 */
export function GlitchText({
  children,
  anime = false,
  decalage = 2,
  couleurs = ['#35e0ff', '#ff3d7f'],
  className,
}: {
  children: string;
  /** Faux par défaut. Voir la note sur la photosensibilité. */
  anime?: boolean;
  decalage?: number;
  couleurs?: [string, string];
  className?: string;
}) {
  return (
    <span
      data-texte={children}
      aria-hidden={false}
      className={cn('gl', anime && 'gl-anime', className)}
      style={{
        ['--gl-a' as string]: couleurs[0],
        ['--gl-b' as string]: couleurs[1],
        ['--gl-d' as string]: `${decalage}px`,
      }}
    >
      <GlitchStyles />
      <span>{children}</span>
    </span>
  );
}

/* -------------------------------------------------------------------------- */

/** Surface parasitée — lignes fines et, en option, une bande qui descend. */
export function GlitchPanel({
  children,
  balayage = false,
  lignes = true,
  className,
}: {
  children?: ReactNode;
  /** Faux par défaut : une bande qui descend en boucle attire l'œil en continu. */
  balayage?: boolean;
  lignes?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(lignes && 'gl-tranches', balayage && 'gl-balayage', className)}
      style={{ background: '#12121a', color: '#e8e8f0' }}
    >
      <GlitchStyles />
      <div className="relative">{children}</div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Bloc de texte tronqué façon transmission perdue.
 *
 * Le texte de remplacement est un vrai texte, marqué `aria-hidden`, et le
 * contenu réel reste annoncé. On ne remplace pas l'information par du bruit :
 * on la double.
 */
export function GlitchRedacted({
  children,
  visible = false,
  className,
}: {
  children: string;
  visible?: boolean;
  className?: string;
}) {
  const bruit = children.replace(/[^\s]/g, () => '█▓▒░'[Math.floor(children.length % 4)] ?? '█');
  return (
    <span className={cn('inline-block font-mono', className)}>
      <GlitchStyles />
      {visible ? (
        <span>{children}</span>
      ) : (
        <>
          <span aria-hidden style={{ color: '#5a5a72' }}>{bruit}</span>
          <span className="sr-only">{children}</span>
        </>
      )}
    </span>
  );
}
