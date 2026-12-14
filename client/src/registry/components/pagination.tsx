/*
 * @id     cmscore.registry_components_pagination
 * @do     pagination
 * @role   donnee
 * @layer  ui
 * @human  client — module « pagination ».
 */
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Pagination avec ellipses.
 *
 * Toute la difficulte tient dans la fenetre : afficher les vingt-sept pages
 * d'un resultat est inutilisable, n'en afficher que trois fait perdre le
 * reperage. On garde donc toujours la premiere, la derniere, et un voisinage
 * autour de la page courante — les trous deviennent des ellipses.
 *
 * L'ellipse n'est PAS un bouton : c'est une indication, et la rendre cliquable
 * fait esperer un saut qui n'arrive pas.
 */
function fenetre(courante: number, total: number, voisins = 1): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set<number>([1, total]);
  for (let i = courante - voisins; i <= courante + voisins; i++) if (i > 1 && i < total) pages.add(i);
  const triees = [...pages].sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  triees.forEach((p, i) => {
    if (i > 0 && p - (triees[i - 1] as number) > 1) out.push('…');
    out.push(p);
  });
  return out;
}

export function Pagination({
  page,
  total,
  onChange,
  className,
}: {
  page: number;
  total: number;
  onChange: (p: number) => void;
  className?: string;
}) {
  if (total <= 1) return null;
  const cases = 'grid size-9 place-items-center rounded-lg text-[13px] transition-colors';

  return (
    <nav aria-label="Pagination" className={cn('flex items-center justify-center gap-1', className)}>
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={page <= 1}
        aria-label="Page précédente"
        className={cn(cases, 'text-white/60 hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-30')}
      >
        <ChevronLeft className="size-4" />
      </button>

      {fenetre(page, total).map((p, i) =>
        p === '…' ? (
          <span key={`gap-${i}`} aria-hidden className="grid size-9 place-items-center text-white/25">…</span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onChange(p)}
            aria-current={p === page ? 'page' : undefined}
            aria-label={`Page ${p}`}
            className={cn(cases, p === page ? 'bg-violet-500/25 font-medium text-white' : 'text-white/60 hover:bg-white/10 hover:text-white')}
          >
            {p}
          </button>
        ),
      )}

      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={page >= total}
        aria-label="Page suivante"
        className={cn(cases, 'text-white/60 hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-30')}
      >
        <ChevronRight className="size-4" />
      </button>
    </nav>
  );
}
