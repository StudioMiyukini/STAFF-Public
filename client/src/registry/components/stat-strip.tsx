/*
 * @id     cmscore.registry_components_stat_strip
 * @do     definir_types_mesure
 * @role   donnee
 * @layer  ui
 * @human  client — module « stat-strip ».
 */
import type { ReactNode } from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Bandeau de chiffres.
 *
 * La rangée de mesures des pages produit. Trois décisions.
 *
 * **La variation ne se lit pas qu'à la couleur.** Une flèche donne le sens, un
 * signe le confirme : « +12,4 % » et « −3,1 % » restent distincts en niveaux de
 * gris, et pour les huit pour cent d'hommes qui distinguent mal le rouge du
 * vert.
 *
 * **Une hausse n'est pas toujours une bonne nouvelle.** Un temps de réponse qui
 * monte est mauvais. `sensInverse` sépare la *direction* de la *qualité* — sans
 * quoi on peint en vert une dégradation.
 *
 * **Les nombres sont en chiffres tabulaires.** Sans cela, un compteur qui passe
 * de 9 à 10 change de largeur et fait bouger toute la ligne.
 */

export interface Mesure {
  cle: string;
  libelle: string;
  valeur: ReactNode;
  /** En pourcentage. Positif ou négatif ; zéro affiche un tiret. */
  variation?: number;
  /** Vrai quand une hausse est une mauvaise nouvelle — latence, coût, rebond. */
  sensInverse?: boolean;
  detail?: string;
}

function Variation({ v, inverse }: { v: number; inverse?: boolean }) {
  if (v === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-[12.5px] text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">
        <Minus aria-hidden className="size-3.5" /> stable
      </span>
    );
  }
  const monte = v > 0;
  const bon = inverse ? !monte : monte;
  const Fleche = monte ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={cn('inline-flex items-center gap-1 text-[12.5px] font-medium tabular-nums', bon ? 'text-emerald-400' : 'text-red-400')}>
      <Fleche aria-hidden className="size-3.5" />
      {/* Le signe, en plus de la fleche et de la couleur. */}
      {monte ? '+' : '−'}{Math.abs(v).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %
      <span className="sr-only">{monte ? 'en hausse' : 'en baisse'}, {bon ? 'favorable' : 'défavorable'}</span>
    </span>
  );
}

export function StatStrip({
  mesures,
  colonnes,
  className,
}: {
  mesures: Mesure[];
  /** Colonnes sur grand écran. Défaut : le nombre de mesures, plafonné à 4. */
  colonnes?: 2 | 3 | 4;
  className?: string;
}) {
  const n = colonnes ?? (Math.min(4, mesures.length) as 2 | 3 | 4);
  const grilles = { 2: 'sm:grid-cols-2', 3: 'sm:grid-cols-3', 4: 'sm:grid-cols-2 lg:grid-cols-4' } as const;

  return (
    <dl className={cn('grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-[color:var(--st-filet,rgba(255,255,255,.12))] bg-[color:var(--st-voile,rgba(255,255,255,.04))]', grilles[n], className)}>
      {mesures.map((m) => (
        <div key={m.cle} className="bg-[color:var(--st-fond,#0b0c14)] p-5">
          <dt className="text-[12.5px] uppercase tracking-wide text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">{m.libelle}</dt>
          <dd className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-[clamp(1.5rem,4vw,2rem)] font-semibold tabular-nums leading-none text-[color:var(--st-ink,#fff)]">
              {m.valeur}
            </span>
            {m.variation != null && <Variation v={m.variation} inverse={m.sensInverse} />}
          </dd>
          {m.detail && <p className="mt-2 text-[12px] text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">{m.detail}</p>}
        </div>
      ))}
    </dl>
  );
}
