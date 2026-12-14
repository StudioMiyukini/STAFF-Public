/*
 * @id     cmscore.registry_components_glass_kit
 * @do     glass_styles
 * @role   donnee
 * @layer  ui
 * @human  client — module « glass-kit ».
 */
import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { useStyles } from '@/lib/use-styles';

/**
 * Kit verre dépoli.
 *
 * ---------------------------------------------------------------------------
 * Les trois couches qui font le verre
 * ---------------------------------------------------------------------------
 *   • `backdrop-filter: blur() saturate()` — le flou seul donne du calque
 *     laiteux ; c'est la **saturation** qui fait passer les couleurs du fond
 *     à travers et donne l'impression de matière ;
 *   • un fond à peine teinté, sinon la surface devient un cache opaque et
 *     l'effet ne sert plus à rien ;
 *   • un **liseré clair sur l'arête haute** en `inset 0 1px 0`, qui simule le
 *     bord biseauté qui accroche la lumière. C'est ce troisième détail que la
 *     plupart des imitations oublient, et sans lui la surface reste plate.
 *
 * ---------------------------------------------------------------------------
 * Les deux problèmes que le verre pose, et qui sont traités ici
 * ---------------------------------------------------------------------------
 * **La lisibilité.** Du texte sur un fond flouté a un contraste qui dépend de
 * ce qui passe derrière — c'est-à-dire imprévisible. `voile` pose un dégradé
 * sombre sous le contenu : le contraste redevient une propriété du composant
 * et non une propriété de la photo du client.
 *
 * **Le repli.** `backdrop-filter` n'est pas universel, et le navigateur qui ne
 * le connaît pas affiche une boîte quasi transparente — donc du texte sur
 * n'importe quoi. Le `@supports not` rend alors la surface franchement opaque.
 * Un repli qui dégrade le style vaut mieux qu'un repli qui dégrade la lecture.
 */

export function GlassStyles() {
  useStyles('operateur-verre', `
.verre {
  background: rgba(255,255,255,.09);
  border: 1px solid rgba(255,255,255,.20);
  -webkit-backdrop-filter: blur(18px) saturate(180%);
  backdrop-filter: blur(18px) saturate(180%);
  box-shadow: inset 0 1px 0 rgba(255,255,255,.32), 0 12px 40px rgba(0,0,0,.28);
}
.verre-fort { background: rgba(255,255,255,.16); }
.verre-clic { transition: background .18s ease, translate .18s ease; }
.verre-clic:hover { background: rgba(255,255,255,.20); }
.verre-clic:active { translate: 0 1px; }

/* Sans backdrop-filter, la surface deviendrait un cadre transparent : on la
   rend franchement opaque plutot que de laisser le texte sur le decor. */
@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .verre { background: rgba(18,18,28,.86); }
  .verre-fort { background: rgba(18,18,28,.92); }
}

.verre-scene { position: relative; overflow: hidden; background: #0b0b16; }
.verre-tache { position: absolute; border-radius: 9999px; filter: blur(60px); opacity: .75; }
.verre-tache-1 { width: 46%; aspect-ratio: 1; left: -6%; top: -18%; background: #7c3aed; animation: verre-derive-1 22s ease-in-out infinite alternate; }
.verre-tache-2 { width: 42%; aspect-ratio: 1; right: -8%; top: 10%; background: #06b6d4; animation: verre-derive-2 27s ease-in-out infinite alternate; }
.verre-tache-3 { width: 38%; aspect-ratio: 1; left: 28%; bottom: -22%; background: #ec4899; animation: verre-derive-3 31s ease-in-out infinite alternate; }
@keyframes verre-derive-1 { to { translate: 18% 22%; } }
@keyframes verre-derive-2 { to { translate: -14% 26%; } }
@keyframes verre-derive-3 { to { translate: 12% -18%; } }

@media (prefers-reduced-motion: reduce) {
  .verre-tache { animation: none; }
  .verre-clic { transition: none; }
}
`);
  return null;
}

/* -------------------------------------------------------------------------- */

export function GlassPanel({
  children,
  titre,
  voile = false,
  fort = false,
  rayon = 20,
  className,
}: {
  children?: ReactNode;
  titre?: ReactNode;
  /** Assombrit le fond sous le contenu. À mettre dès qu'il y a du texte long. */
  voile?: boolean;
  fort?: boolean;
  rayon?: number;
  className?: string;
}) {
  return (
    <div className={cn('verre relative overflow-hidden', fort && 'verre-fort', className)} style={{ borderRadius: rayon }}>
      <GlassStyles />
      {voile && (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0"
          style={{ background: 'linear-gradient(180deg, rgba(6,6,14,.10), rgba(6,6,14,.55))' }}
        />
      )}
      <div className="relative p-5">
        {titre && <h3 className="mb-2 text-[15px] font-semibold text-white">{titre}</h3>}
        <div className="text-[13.5px] leading-relaxed text-white/75">{children}</div>
      </div>
    </div>
  );
}

/* -------------------------------------------------------------------------- */

export function GlassButton({
  children,
  primaire = false,
  className,
  ...props
}: { children: ReactNode; primaire?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <>
      <GlassStyles />
      <button
        type="button"
        {...props}
        className={cn(
          'verre verre-clic rounded-full px-5 py-2 text-[13.5px] font-medium text-white',
          primaire && 'verre-fort',
          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70',
          'disabled:cursor-not-allowed disabled:opacity-40',
          className,
        )}
      >
        {children}
      </button>
    </>
  );
}

/* -------------------------------------------------------------------------- */

export function GlassField({
  label,
  className,
  id,
  ...props
}: { label: string } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div className={cn('grid gap-1.5', className)}>
      <GlassStyles />
      <label htmlFor={id} className="text-[12.5px] font-medium text-white/70">{label}</label>
      <input
        id={id}
        {...props}
        className="verre rounded-xl px-3.5 py-2 text-[13.5px] text-white outline-none placeholder:text-white/35 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/70"
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */

/** Barre flottante — le cas d'usage le plus honnête du verre : un décor défile dessous. */
export function GlassNav({
  marque,
  liens,
  action,
  className,
}: {
  marque: ReactNode;
  liens: { libelle: string; href: string; actif?: boolean }[];
  action?: ReactNode;
  className?: string;
}) {
  return (
    <nav className={cn('verre flex items-center gap-4 rounded-full px-4 py-2', className)}>
      <GlassStyles />
      <span className="text-[14px] font-semibold text-white">{marque}</span>
      <ul className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {liens.map((l) => (
          <li key={l.libelle}>
            <a
              href={l.href}
              aria-current={l.actif ? 'page' : undefined}
              className={cn(
                'whitespace-nowrap rounded-full px-3 py-1.5 text-[13px] transition-colors',
                l.actif ? 'bg-white/20 text-white' : 'text-white/65 hover:bg-white/10 hover:text-white',
              )}
            >
              {l.libelle}
            </a>
          </li>
        ))}
      </ul>
      {action}
    </nav>
  );
}

/* -------------------------------------------------------------------------- */

/** Décor animé, pour que le verre ait quelque chose à flouter. */
export function GlassScene({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <div className={cn('verre-scene', className)}>
      <GlassStyles />
      <span aria-hidden className="verre-tache verre-tache-1" />
      <span aria-hidden className="verre-tache verre-tache-2" />
      <span aria-hidden className="verre-tache verre-tache-3" />
      <div className="relative">{children}</div>
    </div>
  );
}
