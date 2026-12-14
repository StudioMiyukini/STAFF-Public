/*
 * @id     cmscore.registry_components_gacha_kit
 * @do     gacha_styles
 * @role   donnee
 * @layer  ui
 * @human  client — module « gacha-kit ».
 */
import { useEffect, useState } from 'react';
import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Kit tirage — l'écran de bannière des jeux à tirage aléatoire.
 *
 * ---------------------------------------------------------------------------
 * Les deux effets, et comment ils tiennent sans une image
 * ---------------------------------------------------------------------------
 *   • **la couronne de rayons** — un `repeating-conic-gradient`. Une seule
 *     déclaration produit les vingt-quatre rayons d'un éclat de révélation, là
 *     où il faudrait autrement un SVG ou une image ; elle tourne lentement pour
 *     rester vivante sans attirer l'œil ;
 *   • **la carte qui se retourne** — deux faces empilées, `rotateY` sur le
 *     parent et `backface-visibility: hidden` sur chacune. Aucune animation de
 *     position, donc rien à synchroniser : la face avant disparaît exactement
 *     quand l'arrière apparaît.
 *
 * ---------------------------------------------------------------------------
 * Sur le compteur de garantie
 * ---------------------------------------------------------------------------
 * C'est le seul élément de cet écran qui porte une information dont dépend une
 * décision. Il est donc traité comme une barre de progression réelle : valeur,
 * minimum et maximum exposés, et l'état « garanti » **annoncé** et non
 * seulement coloré en or. Un compteur dont la valeur ne vit que dans le pixel
 * n'informe que ceux qui voient.
 *
 * ---------------------------------------------------------------------------
 * Origine
 * ---------------------------------------------------------------------------
 * Le genre est repris, rien d'autre : aucun nom d'univers, aucun personnage,
 * aucune icône, aucun logo, aucune image. Les ornements sont calculés.
 */

const OR = '#d3bc8e';

export function GachaStyles() {
  useStyles('operateur-gacha', `
.gc {
  --or: ${OR};
  font-family: var(--gc-police, "Iowan Old Style", Georgia, serif);
}

/* Quarante-cinq rayons en une declaration.

   Deux reglages font tout : la LARGEUR angulaire et l'opacite. A 3 degres et
   .28, les rayons deviennent des projecteurs gris qui ecrasent le contenu ; a
   1,6 degre et .16, ils redeviennent un eclat. Le masque radial les efface au
   centre, la ou le texte se pose. */
.gc-rayons {
  position: absolute; inset: -35%;
  background: repeating-conic-gradient(from 0deg,
    rgba(255,232,178,.16) 0deg 1.6deg,
    transparent 1.6deg 8deg);
  -webkit-mask: radial-gradient(closest-side, transparent 22%, #000 62%, #000 100%);
  mask: radial-gradient(closest-side, transparent 22%, #000 62%, #000 100%);
  animation: gc-tourne 42s linear infinite;
  pointer-events: none;
}
@keyframes gc-tourne { to { rotate: 1turn; } }

.gc-scene { perspective: 900px; }
.gc-carte {
  position: relative; transform-style: preserve-3d;
  transition: rotate .62s cubic-bezier(.3,.7,.3,1);
}
.gc-carte-ouverte { rotate: y 180deg; }
.gc-face {
  position: absolute; inset: 0;
  backface-visibility: hidden; -webkit-backface-visibility: hidden;
  display: grid; place-items: center;
  border-radius: 10px; overflow: hidden;
}
.gc-face-dos { rotate: y 180deg; }

.gc-jauge { background: rgba(255,255,255,.14); }
.gc-jauge-plein { background: linear-gradient(90deg,#8fb4e8,#d3bc8e); transition: width .3s ease; }
.gc-jauge-garanti { background: linear-gradient(90deg,#e6c476,#fff0c4); }

@media (prefers-reduced-motion: reduce) {
  .gc-rayons { animation: none; }
  .gc-carte { transition: none; }
  .gc-jauge-plein { transition: none; }
}
`);
  return null;
}

/* -------------------------------------------------------------------------- */

export function GachaBanner({
  titre,
  sousTitre,
  children,
  action,
  className,
}: {
  titre: ReactNode;
  sousTitre?: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn('gc relative overflow-hidden rounded-xl p-6 sm:p-8', className)}
      style={{
        background: 'radial-gradient(80% 70% at 50% 20%, #3b4a78 0%, #1d2440 60%, #141a2e 100%)',
        border: `1px solid ${OR}`,
        boxShadow: 'inset 0 0 0 3px rgba(211,188,142,.16)',
      }}
    >
      <GachaStyles />
      <span aria-hidden className="gc-rayons" />
      <div className="relative">
        <header className="text-center">
          <h2 className="text-[clamp(1.3rem,4vw,2rem)] font-bold tracking-[0.06em]" style={{ color: '#f3e7cd' }}>
            {titre}
          </h2>
          {sousTitre && <p className="mt-1.5 text-[12.5px] tracking-[0.16em] text-[#b9c2dd]">{sousTitre}</p>}
        </header>
        {children && <div className="mt-6">{children}</div>}
        {action && <div className="mt-7 flex flex-wrap justify-center gap-3">{action}</div>}
      </div>
    </section>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Compteur de garantie.
 *
 * `role="progressbar"` avec sa valeur réelle, et l'état « garanti » écrit en
 * toutes lettres dans le libellé accessible. La teinte dorée le double, elle ne
 * le remplace pas.
 */
export function GachaPity({
  valeur,
  seuil,
  libelle = 'Avant garantie',
  className,
}: {
  valeur: number;
  seuil: number;
  libelle?: string;
  className?: string;
}) {
  const borne = Math.min(valeur, seuil);
  const garanti = borne >= seuil;
  const reste = Math.max(0, seuil - borne);

  return (
    <div className={cn('gc', className)}>
      <GachaStyles />
      <div className="mb-1.5 flex items-baseline justify-between gap-3">
        <span className="text-[12px] uppercase tracking-[0.16em] text-[#b9c2dd]">{libelle}</span>
        <span className="text-[12.5px] font-semibold tabular-nums" style={{ color: garanti ? '#f3d998' : '#dfe5f5' }}>
          {garanti ? 'garantie atteinte' : `${reste} tirage${reste > 1 ? 's' : ''}`}
        </span>
      </div>
      <div
        role="progressbar"
        aria-valuenow={borne}
        aria-valuemin={0}
        aria-valuemax={seuil}
        aria-label={garanti ? `${libelle} : garantie atteinte` : `${libelle} : ${borne} sur ${seuil}, ${reste} restants`}
        className="gc-jauge h-2 overflow-hidden rounded-full"
      >
        <div
          className={cn('h-full rounded-full', garanti ? 'gc-jauge-garanti' : 'gc-jauge-plein')}
          style={{ width: `${(borne / seuil) * 100}%` }}
        />
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export function GachaButton({
  children,
  cout,
  className,
  ...props
}: {
  children: ReactNode;
  /** Affiché sous le libellé. Rester exact : c'est une information de prix. */
  cout?: string;
} & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <>
      <GachaStyles />
      <button
        type="button"
        {...props}
        className={cn(
          'gc grid gap-0.5 rounded-full px-8 py-2.5 text-center outline-none transition-[filter,translate] duration-150',
          'hover:brightness-110 active:translate-y-px',
          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
          'disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:brightness-100',
          'motion-reduce:transition-none',
          className,
        )}
        style={{
          background: 'linear-gradient(180deg,#e9d2a0 0%,#c9a86a 100%)',
          border: `1px solid ${OR}`,
          color: '#3b3524',
          boxShadow: '0 4px 16px rgba(211,188,142,.28)',
        }}
      >
        <span className="text-[14px] font-bold tracking-[0.06em]">{children}</span>
        {cout && <span className="text-[11px] tabular-nums opacity-70">{cout}</span>}
      </button>
    </>
  );
}

/* -------------------------------------------------------------------------- */

/**
 * Carte qui se retourne.
 *
 * `ouverte` est piloté par l'appelant : le composant ne décide pas seul du
 * moment où le résultat apparaît, sans quoi il serait impossible d'enchaîner
 * dix révélations.
 */
export function GachaCard({
  ouverte,
  rarete = 5,
  nom,
  type,
  delai = 0,
  onOuvrir,
  className,
}: {
  ouverte: boolean;
  rarete?: 3 | 4 | 5;
  nom: string;
  type?: string;
  /** Décalage d'ouverture, en ms. Pour dérouler une salve de dix. */
  delai?: number;
  onOuvrir?: () => void;
  className?: string;
}) {
  const [montree, setMontree] = useState(ouverte && delai === 0);

  useEffect(() => {
    if (!ouverte) { setMontree(false); return; }
    if (delai === 0) { setMontree(true); return; }
    const t = setTimeout(() => setMontree(true), delai);
    return () => clearTimeout(t);
  }, [ouverte, delai]);

  const fonds = {
    3: 'linear-gradient(160deg,#3f6c8f,#5c9bc4)',
    4: 'linear-gradient(160deg,#5b4a92,#9c7fd4)',
    5: 'linear-gradient(160deg,#9a5f2f,#d0a458)',
  } as const;

  return (
    <div className={cn('gc gc-scene', className)} style={{ aspectRatio: '3 / 4' }}>
      <GachaStyles />
      <div className={cn('gc-carte h-full w-full', montree && 'gc-carte-ouverte')}>
        {/* Face cachée : cliquable tant que la carte n'est pas retournée. */}
        <button
          type="button"
          onClick={onOuvrir}
          disabled={montree}
          aria-label={montree ? undefined : `Révéler : ${nom}`}
          className="gc-face outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f0d493]"
          style={{ background: 'linear-gradient(160deg,#2b3556,#1a2038)', border: `1px solid ${OR}` }}
        >
          <span aria-hidden className="text-[26px]" style={{ color: OR }}>✦</span>
        </button>

        <div
          className="gc-face gc-face-dos flex-col gap-1 p-3 text-center"
          style={{ background: fonds[rarete], border: `1px solid ${OR}` }}
        >
          <span className="text-[13px] font-semibold text-white">{nom}</span>
          {type && <span className="text-[10.5px] uppercase tracking-wide text-white/70">{type}</span>}
          <span className="mt-1 text-[12px]" style={{ color: '#ffe6a8' }} aria-hidden>
            {'★'.repeat(rarete)}
          </span>
          <span className="sr-only">{rarete} étoiles</span>
        </div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** Historique des tirages — une vraie liste, pas un empilement de div. */
export function GachaHistory({
  entrees,
  className,
}: {
  entrees: { cle: string; nom: string; rarete: 3 | 4 | 5; quand?: string }[];
  className?: string;
}) {
  const teintes = { 3: '#9dc4dd', 4: '#c3aef0', 5: '#f0d493' } as const;
  return (
    <div className={cn('gc', className)}>
      <GachaStyles />
      <ul className="divide-y divide-white/8">
        {entrees.map((e) => (
          <li key={e.cle} className="flex items-baseline gap-3 py-2">
            <span className="text-[13px]" style={{ color: teintes[e.rarete], fontWeight: e.rarete === 5 ? 700 : 400 }}>
              {e.nom}
            </span>
            <span className="text-[11px]" style={{ color: teintes[e.rarete] }} aria-hidden>
              {'★'.repeat(e.rarete)}
            </span>
            <span className="sr-only">{e.rarete} étoiles</span>
            {e.quand && <span className="ml-auto shrink-0 text-[11px] tabular-nums text-white/35">{e.quand}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}
