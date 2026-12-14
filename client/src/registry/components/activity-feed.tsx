/*
 * @id     cmscore.registry_components_activity_feed
 * @do     definir_types_evenement
 * @role   donnee
 * @layer  ui
 * @human  client — module « activity-feed ».
 */
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Fil d'activité.
 *
 * L'historique d'un objet — qui a fait quoi, quand. Trois choix qui le rendent
 * lisible plutôt que décoratif.
 *
 * **Le trait vertical s'arrête à l'avant-dernière entrée.** Un trait qui
 * continue sous la dernière pastille suggère une suite qui n'existe pas. C'est
 * le détail que l'œil relève sans savoir pourquoi.
 *
 * **La date est un `<time datetime>`.** « il y a 3 h » est confortable à lire et
 * inexploitable par une machine ; l'attribut porte l'horodatage exact, et
 * l'infobulle la date complète pour qui veut la précision.
 *
 * **C'est une liste ordonnée.** Un fil d'activité a un ordre qui signifie
 * quelque chose ; `<ol>` le dit, une pile de `<div>` non.
 */

export interface Evenement {
  cle: string;
  /** Qui, ou quoi. */
  acteur: ReactNode;
  /** Ce qui s'est passé, en une ligne. */
  action: ReactNode;
  /** Détail secondaire : diff, extrait, commentaire. */
  detail?: ReactNode;
  date: Date;
  icone?: ReactNode;
  ton?: 'neutre' | 'succes' | 'alerte' | 'erreur';
}

const TONS = {
  neutre: 'bg-[color:var(--st-voile,rgba(255,255,255,.04))] text-[color:var(--st-ink-doux,rgba(255,255,255,.62))] ring-[color:var(--st-filet,rgba(255,255,255,.12))]',
  succes: 'bg-emerald-500/15 text-emerald-300 ring-emerald-400/25',
  alerte: 'bg-amber-500/15 text-amber-300 ring-amber-400/25',
  erreur: 'bg-red-500/15 text-red-300 ring-red-400/25',
} as const;

/** Écart relatif, en français, sans dépendance de mise en forme. */
function relatif(d: Date, maintenant: Date) {
  const s = Math.round((maintenant.getTime() - d.getTime()) / 1000);
  if (s < 60) return "à l’instant";
  const m = Math.round(s / 60);
  if (m < 60) return `il y a ${m} min`;
  const h = Math.round(m / 60);
  if (h < 24) return `il y a ${h} h`;
  const j = Math.round(h / 24);
  if (j < 31) return `il y a ${j} j`;
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function ActivityFeed({
  evenements,
  maintenant,
  className,
}: {
  evenements: Evenement[];
  /** Référence de temps. À fournir pour un rendu déterministe côté serveur. */
  maintenant?: Date;
  className?: string;
}) {
  const ref = maintenant ?? new Date();

  return (
    <ol className={cn('relative', className)}>
      {evenements.map((e, i) => {
        const dernier = i === evenements.length - 1;
        return (
          <li key={e.cle} className="relative flex gap-3 pb-5 last:pb-0">
            {/* Le trait s'arrete avant la derniere pastille. */}
            {!dernier && <span aria-hidden className="absolute left-[15px] top-8 h-[calc(100%-1.5rem)] w-px bg-[color:var(--st-voile,rgba(255,255,255,.04))]" />}

            <span
              aria-hidden
              className={cn('relative z-[1] grid size-8 shrink-0 place-items-center rounded-full ring-1', TONS[e.ton ?? 'neutre'])}
            >
              {e.icone ?? <span className="size-1.5 rounded-full bg-current" />}
            </span>

            <div className="min-w-0 flex-1 pt-1">
              <p className="text-[13.5px] leading-snug text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]">
                <span className="font-medium text-[color:var(--st-ink,#fff)]">{e.acteur}</span>{' '}
                {e.action}
              </p>
              {e.detail && (
                <div className="mt-1.5 rounded-lg border border-[color:var(--st-filet,rgba(255,255,255,.12))] bg-[color:var(--st-voile,rgba(255,255,255,.04))] px-3 py-2 text-[12.5px] text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]">
                  {e.detail}
                </div>
              )}
              <time
                dateTime={e.date.toISOString()}
                title={e.date.toLocaleString('fr-FR')}
                className="mt-1 block text-[11.5px] text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]"
              >
                {relatif(e.date, ref)}
              </time>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
