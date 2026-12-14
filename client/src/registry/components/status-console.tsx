/*
 * @id     cmscore.registry_components_status_console
 * @do     definir_types_ligne_etat
 * @role   donnee
 * @layer  ui
 * @human  client — module « status-console ».
 */
import { Server } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface LigneEtat {
  /** Ce qui tourne. */
  nom: string;
  /** Pastille de couleur à gauche. */
  couleur?: string;
  /** Colonne de droite : année, version, région… */
  meta?: string;
  /** Étiquette d'état : « en production », « en ligne »… */
  etat?: string;
}

/**
 * Liste de services présentée comme une fenêtre de terminal.
 *
 * Écrit pour un portfolio d'infrastructure : montrer ce qui tourne vaut mieux
 * que de l'affirmer. Le composant n'invente RIEN — pas de disponibilité, pas de
 * métrique inventée. Ce qui n'est pas passé en `meta` ou `etat` n'apparaît pas.
 */
export function StatusConsole({
  titre = 'production',
  lignes,
  chargement = false,
  reste,
  onReste,
  className,
}: {
  titre?: string;
  lignes: LigneEtat[];
  chargement?: boolean;
  /** Nombre d'éléments non affichés, pour le pied de liste. */
  reste?: number;
  onReste?: () => void;
  className?: string;
}) {
  return (
    <div className={cn('overflow-hidden rounded-2xl border border-[color:var(--st-filet,rgba(255,255,255,.12))] bg-[color:var(--st-voile,rgba(255,255,255,.04))] shadow-2xl backdrop-blur-xl', className)}>
      <div className="flex items-center gap-2 border-b border-[color:var(--st-filet,rgba(255,255,255,.12))] bg-[color:var(--st-voile,rgba(255,255,255,.04))] px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-red-400/70" />
        <span className="size-2.5 rounded-full bg-amber-400/70" />
        <span className="size-2.5 rounded-full bg-emerald-400/70" />
        <span className="ml-2 inline-flex items-center gap-1.5 font-mono text-[11.5px] text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">
          <Server className="size-3.5" /> {titre}
        </span>
      </div>

      <ul className="divide-y divide-[color:var(--st-filet,rgba(255,255,255,.12))] font-mono text-[12.5px]">
        {chargement && <li className="px-4 py-3 text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">chargement…</li>}
        {!chargement && lignes.length === 0 && <li className="px-4 py-3 text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">rien à afficher</li>}
        {lignes.map((l, i) => (
          <li
            key={l.nom}
            className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[color:var(--st-voile,rgba(255,255,255,.04))]"
            style={{ animation: 'console-apparait .5s ease-out both', animationDelay: `${140 + i * 90}ms` }}
          >
            <span className="size-1.5 shrink-0 rounded-full" style={{ background: l.couleur || 'var(--st-accent, #8b5cf6)' }} />
            <span className="truncate text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]">{l.nom}</span>
            {l.meta && <span className="ml-auto shrink-0 text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">{l.meta}</span>}
            {l.etat && (
              <span className="shrink-0 rounded border border-[color:var(--st-filet,rgba(255,255,255,.12))] px-1.5 py-0.5 text-[10.5px] uppercase tracking-wide text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]">
                {l.etat}
              </span>
            )}
          </li>
        ))}
      </ul>

      {typeof reste === 'number' && reste > 0 && (
        <button
          type="button"
          onClick={onReste}
          className="block w-full border-t border-[color:var(--st-filet,rgba(255,255,255,.12))] px-4 py-2.5 text-center font-mono text-[11.5px] text-[color:var(--st-ink-faible,rgba(255,255,255,.4))] transition-colors hover:bg-[color:var(--st-voile,rgba(255,255,255,.04))] hover:text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]"
        >
          + {reste} autres
        </button>
      )}
      <style>{`
        @keyframes console-apparait {
          from { opacity: 0; transform: translateY(6px); }
          to   { opacity: 1; transform: none; }
        }
      `}</style>
    </div>
  );
}
