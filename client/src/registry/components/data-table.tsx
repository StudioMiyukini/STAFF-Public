/*
 * @id     cmscore.registry_components_data_table
 * @do     definir_types_colonne
 * @role   donnee
 * @layer  ui
 * @human  client — module « data-table ».
 */
import { useMemo, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface Colonne<T> {
  cle: string;
  entete: string;
  /** Rendu d'une cellule. Absent = valeur brute de `cle`. */
  cellule?: (ligne: T) => ReactNode;
  /** Valeur servant au tri. Absent = valeur brute de `cle`. */
  tri?: (ligne: T) => string | number;
  /** Aligne à droite : montants, quantités. */
  nombre?: boolean;
  /** Masqué sous `md` — les colonnes secondaires d'un tableau large. */
  secondaire?: boolean;
}

/**
 * Tableau triable, qui devient une liste de cartes sur téléphone.
 *
 * Un tableau de données à 390 px est illisible : soit il déborde, soit les
 * colonnes deviennent des colonnes de deux caractères. Ici la même donnée se
 * rend en `<table>` à partir de `md`, et en cartes empilées en dessous — avec
 * le nom de colonne devant chaque valeur, sinon on ne sait plus ce qu'on lit.
 *
 * Le tri passe par un `<button>` dans le `<th>` et `aria-sort` sur la colonne :
 * c'est ce qui l'annonce, pas la flèche.
 */
export function DataTable<T extends Record<string, unknown>>({
  colonnes,
  lignes,
  cleLigne,
  vide,
  className,
}: {
  colonnes: Colonne<T>[];
  lignes: T[];
  cleLigne: (l: T) => string;
  /** Affiché quand il n'y a rien. */
  vide?: ReactNode;
  className?: string;
}) {
  const [tri, setTri] = useState<{ cle: string; sens: 'asc' | 'desc' } | null>(null);

  const triees = useMemo(() => {
    if (!tri) return lignes;
    const col = colonnes.find((c) => c.cle === tri.cle);
    if (!col) return lignes;
    const valeur = col.tri ?? ((l: T) => (l[col.cle] as string | number) ?? '');
    return [...lignes].sort((a, b) => {
      const x = valeur(a), y = valeur(b);
      const d = typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'fr');
      return tri.sens === 'asc' ? d : -d;
    });
  }, [lignes, colonnes, tri]);

  const basculer = (cle: string) =>
    setTri((t) => (t?.cle !== cle ? { cle, sens: 'asc' } : t.sens === 'asc' ? { cle, sens: 'desc' } : null));

  if (lignes.length === 0 && vide) return <>{vide}</>;

  return (
    <div className={className}>
      {/* Tablette et au-delà : un vrai tableau. */}
      <table className="hidden w-full border-collapse text-[13px] md:table">
        <thead>
          <tr>
            {colonnes.map((c) => (
              <th
                key={c.cle}
                scope="col"
                aria-sort={tri?.cle === c.cle ? (tri.sens === 'asc' ? 'ascending' : 'descending') : 'none'}
                className={cn(
                  'border-b border-white/12 px-3 py-2.5 text-left font-medium text-white/50',
                  c.nombre && 'text-right',
                  c.secondaire && 'hidden lg:table-cell',
                )}
              >
                <button
                  type="button"
                  onClick={() => basculer(c.cle)}
                  className={cn('inline-flex items-center gap-1.5 hover:text-white', c.nombre && 'flex-row-reverse')}
                >
                  {c.entete}
                  {tri?.cle === c.cle
                    ? (tri.sens === 'asc' ? <ArrowUp className="size-3" /> : <ArrowDown className="size-3" />)
                    : <ArrowUpDown className="size-3 opacity-30" />}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {triees.map((l) => (
            <tr key={cleLigne(l)} className="transition-colors hover:bg-white/[0.03]">
              {colonnes.map((c) => (
                <td
                  key={c.cle}
                  className={cn(
                    'border-b border-white/[0.07] px-3 py-2.5 text-white/80',
                    c.nombre && 'text-right tabular-nums',
                    c.secondaire && 'hidden lg:table-cell',
                  )}
                >
                  {c.cellule ? c.cellule(l) : String(l[c.cle] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>

      {/* Téléphone : une carte par ligne, chaque valeur précédée de sa colonne. */}
      <ul className="flex flex-col gap-2 md:hidden">
        {triees.map((l) => (
          <li key={cleLigne(l)} className="rounded-xl border border-white/10 bg-white/[0.03] p-3">
            <dl className="flex flex-col gap-1.5 text-[13px]">
              {colonnes.map((c) => (
                <div key={c.cle} className="flex items-baseline gap-3">
                  <dt className="min-w-24 shrink-0 text-white/45">{c.entete}</dt>
                  <dd className={cn('min-w-0 flex-1 text-white/85', c.nombre && 'text-right tabular-nums')}>
                    {c.cellule ? c.cellule(l) : String(l[c.cle] ?? '')}
                  </dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </div>
  );
}
