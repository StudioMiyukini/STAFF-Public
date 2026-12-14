/*
 * @id     cmscore.registry_components_progress
 * @do     progress
 * @role   donnee
 * @layer  ui
 * @human  client — module « progress ».
 */
import { cn } from '@/lib/cn';

/**
 * Barre de progression.
 *
 * Deux modes, et les confondre est une faute courante :
 *
 *   • **déterminée** — on connaît l'avancement. `aria-valuenow` le porte, et un
 *     lecteur d'écran annonce « 40 % ».
 *   • **indéterminée** — on ne sait pas. `aria-valuenow` est alors ABSENT, ce
 *     qui est la façon normalisée de dire « en cours, durée inconnue ». Mettre
 *     0 à la place ferait annoncer « 0 % » indéfiniment.
 *
 * Sous `prefers-reduced-motion`, la bande indéterminée cesse de glisser et
 * devient une barre pleine atténuée : l'information reste, le mouvement part.
 */
export function Progress({
  valeur,
  max = 100,
  libelle,
  className,
}: {
  /** Absent = indéterminée. */
  valeur?: number;
  max?: number;
  libelle: string;
  className?: string;
}) {
  const determinee = typeof valeur === 'number';
  const pct = determinee ? Math.min(100, Math.max(0, (valeur / max) * 100)) : 0;

  return (
    <div
      role="progressbar"
      aria-label={libelle}
      aria-valuemin={0}
      aria-valuemax={max}
      {...(determinee ? { 'aria-valuenow': valeur } : {})}
      className={cn('relative h-1.5 w-full overflow-hidden rounded-full bg-white/10', className)}
    >
      {determinee ? (
        <div
          className="h-full rounded-full transition-[width] duration-300"
          style={{ width: `${pct}%`, background: 'linear-gradient(90deg,var(--st-accent, #8b5cf6),#06b6d4)' }}
        />
      ) : (
        <div
          className="absolute inset-y-0 w-1/3 rounded-full motion-safe:animate-[progress-glisse_1.4s_ease-in-out_infinite] motion-reduce:w-full motion-reduce:opacity-40"
          style={{ background: 'linear-gradient(90deg,var(--st-accent, #8b5cf6),#06b6d4)' }}
        />
      )}
      <style>{`
        @keyframes progress-glisse {
          0%   { left: -35%; }
          100% { left: 100%; }
        }
      `}</style>
    </div>
  );
}
