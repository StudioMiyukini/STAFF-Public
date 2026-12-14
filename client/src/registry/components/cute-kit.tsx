/*
 * @id     cmscore.registry_components_cute_kit
 * @do     definir_types_teinte_cute
 * @role   donnee
 * @layer  ui
 * @human  client — module « cute-kit ».
 */
import { useEffect, useRef, type ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Kit « mignon » — l'esthétique des interfaces de jeu : gros arrondis, palette
 * pastel, boutons en relief qui s'enfoncent au clic.
 *
 * Tout est dessiné en CSS. Aucune image, aucun sprite : le kit pèse ce que
 * pèse ce fichier, se recolore par une propriété, et reste net à tous les
 * zooms — ce qu'aucun pack d'assets bitmap ne sait faire.
 *
 * ---------------------------------------------------------------------------
 * Ce qui fait le style, techniquement
 * ---------------------------------------------------------------------------
 * Trois recettes, et elles sont toutes dans le relief :
 *
 *   • la **lèvre** sous les éléments — `box-shadow: 0 Npx 0 <teinte foncée>`,
 *     sans flou. C'est un aplat décalé, pas une ombre portée : le flou donne
 *     du réalisme, l'aplat donne du jouet ;
 *   • l'**enfoncement au clic** — on translate de la hauteur exacte de la
 *     lèvre et on la supprime. Le total ne bouge pas, donc rien ne saute
 *     autour ;
 *   • le **liseré clair en haut**, en `inset` : la lumière vient d'en haut,
 *     c'est ce qui donne le galet plutôt que le rectangle colorié.
 *
 * L'accessibilité n'est pas sacrifiée au style : contrastes tenus sur le texte,
 * focus visible, et l'enfoncement se coupe sous `prefers-reduced-motion`.
 */

export type TeinteCute = 'bleu' | 'rouge' | 'jaune' | 'menthe' | 'creme' | 'prune';

interface Teinte { face: string; levre: string; encre: string; bord: string }

/** Palette pastel saturée : assez vive pour le jeu, assez sombre pour le texte. */
const TEINTES: Record<TeinteCute, Teinte> = {
  bleu:   { face: '#5aa9e6', levre: '#3d7fb5', encre: '#ffffff', bord: '#2f6491' },
  rouge:  { face: '#f2696b', levre: '#c24a4d', encre: '#ffffff', bord: '#9c3639' },
  jaune:  { face: '#f7c948', levre: '#c99e2e', encre: '#5b4410', bord: '#a37f22' },
  menthe: { face: '#6fcf97', levre: '#4aa373', encre: '#153a28', bord: '#3a8058' },
  creme:  { face: '#f6e7c8', levre: '#d9c39c', encre: '#6b543a', bord: '#b9a179' },
  prune:  { face: '#b98fd9', levre: '#8f68ad', encre: '#ffffff', bord: '#71518b' },
};

// ---------------------------------------------------------------------------
// Bouton
// ---------------------------------------------------------------------------

export function CuteButton({
  children,
  teinte = 'bleu',
  taille = 'moyen',
  pleineLargeur,
  className,
  ...props
}: {
  children: ReactNode;
  teinte?: TeinteCute;
  taille?: 'petit' | 'moyen' | 'grand';
  pleineLargeur?: boolean;
} & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const t = TEINTES[teinte];
  const levre = taille === 'petit' ? 3 : taille === 'grand' ? 6 : 4;

  return (
    <button
      {...props}
      className={cn(
        'relative inline-flex select-none items-center justify-center gap-2 font-extrabold tracking-tight',
        'transition-[transform,box-shadow] duration-75 active:translate-y-[var(--levre)] active:shadow-none',
        'motion-reduce:active:translate-y-0 motion-reduce:transition-none',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
        'disabled:cursor-not-allowed disabled:opacity-55 disabled:active:translate-y-0',
        taille === 'petit' && 'min-h-9 rounded-xl px-3.5 text-[13px]',
        taille === 'moyen' && 'min-h-12 rounded-2xl px-5 text-[15px]',
        taille === 'grand' && 'min-h-14 rounded-[1.25rem] px-7 text-[17px]',
        pleineLargeur && 'w-full',
        className,
      )}
      style={{
        ['--levre' as string]: `${levre}px`,
        background: t.face,
        color: t.encre,
        border: `2px solid ${t.bord}`,
        // Lèvre nette + liseré clair intérieur : l'aplat décalé fait le jouet,
        // le liseré fait le galet.
        boxShadow: `0 ${levre}px 0 ${t.levre}, inset 0 2px 0 rgba(255,255,255,.45)`,
        ...props.style,
      }}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Bouton d'icône carré — les grilles du pack d'origine
// ---------------------------------------------------------------------------

export function CuteIconButton({
  children,
  teinte = 'creme',
  libelle,
  className,
  ...props
}: {
  children: ReactNode;
  teinte?: TeinteCute;
  /** Obligatoire : un bouton d'icône sans libellé n'est pas annonçable. */
  libelle: string;
} & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'>) {
  const t = TEINTES[teinte];
  return (
    <button
      {...props}
      aria-label={libelle}
      title={libelle}
      className={cn(
        'grid size-11 select-none place-items-center rounded-xl transition-[transform,box-shadow] duration-75',
        'active:translate-y-[3px] active:shadow-none motion-reduce:active:translate-y-0',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
        className,
      )}
      style={{
        background: t.face,
        color: t.encre,
        border: `2px solid ${t.bord}`,
        boxShadow: `0 3px 0 ${t.levre}, inset 0 2px 0 rgba(255,255,255,.45)`,
      }}
    >
      {children}
    </button>
  );
}

// ---------------------------------------------------------------------------
// Panneau
// ---------------------------------------------------------------------------

export function CutePanel({
  children,
  titre,
  teinte = 'creme',
  className,
}: {
  children?: ReactNode;
  titre?: ReactNode;
  teinte?: TeinteCute;
  className?: string;
}) {
  const t = TEINTES[teinte];
  return (
    <div
      className={cn('rounded-[1.4rem] p-1.5', className)}
      style={{ background: t.face, border: `2px solid ${t.bord}`, boxShadow: `0 5px 0 ${t.levre}` }}
    >
      {titre && (
        <div className="px-3 pb-1.5 pt-1 text-center text-[14px] font-extrabold" style={{ color: t.encre }}>
          {titre}
        </div>
      )}
      <div
        className="rounded-[1rem] p-4"
        style={{ background: '#fffaf0', border: `2px solid ${t.bord}`, color: '#6b543a', boxShadow: 'inset 0 2px 6px rgba(0,0,0,.06)' }}
      >
        {children}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Jauge segmentée — vie, expérience, progression
// ---------------------------------------------------------------------------

export function CuteBar({
  valeur,
  max = 100,
  teinte = 'rouge',
  libelle,
  segments = 0,
  className,
}: {
  valeur: number;
  max?: number;
  teinte?: TeinteCute;
  libelle: string;
  /** Nombre de crans dessinés par-dessus. 0 = jauge lisse. */
  segments?: number;
  className?: string;
}) {
  const t = TEINTES[teinte];
  const pct = Math.min(100, Math.max(0, (valeur / max) * 100));
  return (
    <div
      role="progressbar"
      aria-label={libelle}
      aria-valuenow={valeur}
      aria-valuemin={0}
      aria-valuemax={max}
      className={cn('relative h-6 w-full overflow-hidden rounded-full', className)}
      style={{ background: '#e8dcc4', border: '2px solid #b9a179', boxShadow: 'inset 0 2px 4px rgba(0,0,0,.15)' }}
    >
      <div
        className="h-full rounded-full transition-[width] duration-300"
        style={{ width: `${pct}%`, background: t.face, boxShadow: `inset 0 2px 0 rgba(255,255,255,.5)` }}
      />
      {segments > 0 && (
        <div aria-hidden className="pointer-events-none absolute inset-0 flex">
          {Array.from({ length: segments }, (_, i) => (
            <span key={i} className="flex-1" style={{ borderRight: i < segments - 1 ? '2px solid rgba(0,0,0,.14)' : undefined }} />
          ))}
        </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Case d'inventaire
// ---------------------------------------------------------------------------

export function CuteSlot({
  children,
  quantite,
  vide,
  libelle,
  onClick,
  className,
}: {
  children?: ReactNode;
  quantite?: number;
  vide?: boolean;
  libelle?: string;
  onClick?: () => void;
  className?: string;
}) {
  const Balise = onClick ? 'button' : 'div';
  return (
    <Balise
      {...(onClick ? { onClick, type: 'button' as const, 'aria-label': libelle } : {})}
      className={cn(
        'relative grid size-14 place-items-center rounded-xl transition-transform duration-75',
        onClick && 'active:translate-y-[2px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
        className,
      )}
      style={{
        background: vide ? '#efe3cc' : '#fffaf0',
        border: '2px solid #b9a179',
        boxShadow: vide ? 'inset 0 3px 6px rgba(0,0,0,.14)' : '0 3px 0 #d9c39c, inset 0 2px 0 rgba(255,255,255,.6)',
      }}
    >
      {children}
      {typeof quantite === 'number' && quantite > 1 && (
        <span
          className="absolute -bottom-1 -right-1 grid min-w-5 place-items-center rounded-full px-1 text-[11px] font-extrabold"
          style={{ background: '#f7c948', color: '#5b4410', border: '2px solid #a37f22' }}
        >
          {quantite}
        </span>
      )}
    </Balise>
  );
}

// ---------------------------------------------------------------------------
// Modale
// ---------------------------------------------------------------------------

export function CuteDialog({
  ouvert,
  onClose,
  titre,
  children,
  pied,
  teinte = 'bleu',
}: {
  ouvert: boolean;
  onClose: () => void;
  titre: string;
  children?: ReactNode;
  pied?: ReactNode;
  teinte?: TeinteCute;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (ouvert && !d.open) d.showModal();
    if (!ouvert && d.open) d.close();
  }, [ouvert]);

  const t = TEINTES[teinte];

  return (
    <dialog
      ref={ref}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) onClose();
      }}
      aria-labelledby="cute-titre"
      className="m-auto w-[min(26rem,calc(100vw-2rem))] rounded-[1.4rem] border-0 bg-transparent p-0 backdrop:bg-[#c96a8a]/45 backdrop:backdrop-blur-sm"
    >
      <div className="p-1.5" style={{ background: t.face, borderRadius: '1.4rem', border: `2px solid ${t.bord}`, boxShadow: `0 6px 0 ${t.levre}` }}>
        <h2 id="cute-titre" className="px-3 pb-2 pt-1.5 text-center text-[16px] font-extrabold" style={{ color: t.encre }}>
          {titre}
        </h2>
        <div
          className="rounded-[1rem] p-4 text-center text-[14px] leading-relaxed"
          style={{ background: '#fffaf0', border: `2px solid ${t.bord}`, color: '#6b543a' }}
        >
          {children}
          {pied && <div className="mt-4 flex justify-center gap-2">{pied}</div>}
        </div>
      </div>
    </dialog>
  );
}
