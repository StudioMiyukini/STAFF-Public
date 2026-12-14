import type { ReactNode } from 'react';
import { Minus, Plus } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Jauge de ressource — points de vie, de magie, d'endurance.
 *
 * ---------------------------------------------------------------------------
 * `meter`, pas `progressbar`
 * ---------------------------------------------------------------------------
 * Une barre de vie n'avance vers rien : elle mesure un stock dans un intervalle
 * connu. C'est la définition du rôle `meter`. `progressbar` annoncerait une
 * tâche en cours, et certains lecteurs d'écran diraient « 35 % chargé ».
 *
 * ---------------------------------------------------------------------------
 * Le chiffre reste écrit
 * ---------------------------------------------------------------------------
 * « 23 / 35 » est toujours affiché à côté de la barre. À la table, on lit le
 * chiffre ; la barre sert à voir d'un coup d'œil qu'on est bas. Sous le quart,
 * le chiffre passe en rouge ET la barre prend des hachures : l'alerte ne repose
 * pas sur la seule couleur.
 *
 * ---------------------------------------------------------------------------
 * Contrôles
 * ---------------------------------------------------------------------------
 * Passez `onChange` et la jauge reçoit ses boutons −, + et « Plein ». Ils ont un
 * libellé accessible complet (« Retirer un point de vie »), se désactivent aux
 * bornes, et la valeur est toujours bornée entre 0 et `max` avant d'être
 * transmise.
 *
 * Les couleurs neutres suivent le contrat de jetons `--st-*` du registre :
 * la jauge se lit sur fond sombre par défaut, et sur fond clair une fois ces
 * jetons posés. L'alerte lit `--st-alerte` : rouge clair par défaut, à poser
 * en rouge sombre (#b42318) sur fond clair pour garder 4,5:1.
 */

export type TeinteJauge = 'vie' | 'magie' | 'vigueur';

const TEINTES: Record<TeinteJauge, { barre: string; icone: string }> = {
  vie: { barre: 'var(--jauge-vie, linear-gradient(180deg,#ff6b74,#d3313d))', icone: '#e0434e' },
  magie: { barre: 'var(--jauge-magie, linear-gradient(180deg,#6fb4ff,#2a78db))', icone: '#3d8be6' },
  vigueur: { barre: 'var(--jauge-vigueur, linear-gradient(180deg,#f6c453,#d9921a))', icone: '#e2a21c' },
};

/*
 * @id     ui.resourceGauge
 * @do     afficher_jauge_ressource
 * @role   ui
 * @layer  ui
 * @human  Jauge de points de vie, de magie ou de vigueur, avec boutons − / + / Plein facultatifs.
 */
export function ResourceGauge({
  libelle,
  valeur,
  max,
  teinte = 'vie',
  icone,
  onChange,
  pas = 1,
  unite = 'point',
  seuilBas = 0.25,
  desactive,
  formater = String,
  className,
}: {
  libelle: string;
  valeur: number;
  max: number;
  /** Une teinte prête, ou n'importe quelle valeur CSS de fond (couleur, dégradé). */
  teinte?: TeinteJauge | (string & {});
  icone?: ReactNode;
  /** Présent = la jauge affiche ses boutons. */
  onChange?: (valeur: number) => void;
  pas?: number;
  /** Pour les libellés des boutons : « Retirer un point de vie ». */
  unite?: string;
  /** Fraction sous laquelle la jauge passe en alerte. 0 pour ne jamais alerter. */
  seuilBas?: number;
  desactive?: boolean;
  /** Mise en forme du chiffre écrit (ajout Staff : « 412 k / 1,5 M » pour des tokens). Par défaut, tel quel. */
  formater?: (n: number) => string;
  className?: string;
}) {
  const pret = TEINTES[teinte as TeinteJauge];
  const fond = pret ? pret.barre : teinte;
  const pct = max > 0 ? Math.max(0, Math.min(100, (valeur / max) * 100)) : 0;
  const bas = seuilBas > 0 && max > 0 && valeur / max <= seuilBas;
  const regler = (v: number) => onChange?.(Math.max(0, Math.min(max, v)));
  const reste = libelle.replace(/^points? d(e |'|’)/i, '').toLowerCase();
  const nomPoint = `${unite} ${/^[aeiouyàâéèêîôûh]/i.test(reste) ? 'd’' : 'de '}${reste}`;

  const btn =
    'grid size-8 place-items-center rounded-lg border border-[var(--st-filet,rgba(255,255,255,.12))] bg-[var(--st-voile,rgba(255,255,255,.04))] text-[var(--st-ink-doux,rgba(255,255,255,.62))] transition-colors hover:border-[var(--st-ink-faible,rgba(255,255,255,.4))] hover:text-[var(--st-ink,#fff)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:cursor-not-allowed disabled:opacity-40';

  return (
    <div className={cn('flex flex-col gap-2', className)}>
      <div className="flex items-center gap-3">
        {icone && (
          <span className="shrink-0" style={{ color: pret?.icone }} aria-hidden="true">
            {icone}
          </span>
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex items-baseline justify-between gap-2 text-[14px]">
            <span className="text-[var(--st-ink-doux,rgba(255,255,255,.62))]">{libelle}</span>
            <strong
              className={cn('tabular-nums text-[16px]', bas ? 'text-[var(--st-alerte,#ff8a8f)]' : 'text-[var(--st-ink,#fff)]')}
            >
              {formater(valeur)} / {formater(max)}
              {bas && <span className="sr-only"> (bas)</span>}
            </strong>
          </div>
          <div
            role="meter"
            aria-label={libelle}
            aria-valuemin={0}
            aria-valuemax={max}
            aria-valuenow={valeur}
            aria-valuetext={`${formater(valeur)} sur ${formater(max)}`}
            className="h-2.5 overflow-hidden rounded-full bg-[var(--st-filet,rgba(255,255,255,.12))] shadow-[inset_0_1px_2px_rgba(3,12,36,.25)]"
          >
            <span
              className="block h-full rounded-full transition-[width] duration-500 ease-[cubic-bezier(.16,1,.3,1)] motion-reduce:transition-none"
              style={{
                width: `${pct}%`,
                background: bas
                  ? `repeating-linear-gradient(135deg, rgba(255,255,255,.28) 0 4px, transparent 4px 8px), ${fond}`
                  : fond,
              }}
            />
          </div>
        </div>
      </div>

      {onChange && (
        <div className="flex items-center justify-end gap-1.5">
          <button type="button" className={btn} onClick={() => regler(valeur - pas)} disabled={desactive || valeur <= 0} aria-label={`Retirer ${pas > 1 ? pas : 'un'} ${nomPoint}`}>
            <Minus className="size-4" />
          </button>
          <button type="button" className={btn} onClick={() => regler(valeur + pas)} disabled={desactive || valeur >= max} aria-label={`Ajouter ${pas > 1 ? pas : 'un'} ${nomPoint}`}>
            <Plus className="size-4" />
          </button>
          <button
            type="button"
            onClick={() => regler(max)}
            disabled={desactive || valeur >= max}
            className="h-8 rounded-lg px-2.5 text-[13px] font-semibold text-[var(--st-ink-doux,rgba(255,255,255,.62))] transition-colors hover:bg-[var(--st-voile,rgba(255,255,255,.04))] hover:text-[var(--st-ink,#fff)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-current disabled:cursor-not-allowed disabled:opacity-40"
          >
            Plein
          </button>
        </div>
      )}
    </div>
  );
}
