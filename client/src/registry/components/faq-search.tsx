/*
 * @id     cmscore.registry_components_faq_search
 * @do     definir_types_question
 * @role   donnee
 * @layer  ui
 * @human  client — module « faq-search ».
 */
import { useId, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Search } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Foire aux questions avec filtre.
 *
 * Au-delà d'une quinzaine d'entrées, une FAQ sans champ de recherche n'est plus
 * consultée : personne ne lit trente questions pour en trouver une.
 *
 * **Bâti sur `<details>`.** La recherche du navigateur trouve alors le texte des
 * réponses fermées et les ouvre — ce qu'une version en `display: none` rend
 * impossible. C'est aussi ce qui permet d'imprimer la page complète.
 *
 * **La recherche porte sur les réponses, pas seulement sur les questions.** On
 * cherche un mot dont on se souvient — « remboursement », « TVA » — et il est
 * rarement dans l'intitulé.
 *
 * **Le nombre de résultats est annoncé.** Un `aria-live` discret dit « 3
 * questions » : sans lui, filtrer ne produit aucun retour pour qui n'y voit pas.
 */

export interface Question {
  cle: string;
  question: string;
  reponse: ReactNode;
  /** Texte servant à la recherche si la réponse est du JSX. */
  texte?: string;
  categorie?: string;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export function FaqSearch({
  questions,
  placeholder = 'Chercher une question…',
  className,
}: {
  questions: Question[];
  placeholder?: string;
  className?: string;
}) {
  const id = useId();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string | null>(null);

  const categories = useMemo(
    () => [...new Set(questions.map((x) => x.categorie).filter(Boolean))] as string[],
    [questions],
  );

  const resultats = useMemo(() => {
    const n = norm(q.trim());
    return questions.filter((x) => {
      if (cat && x.categorie !== cat) return false;
      if (!n) return true;
      // La recherche porte aussi sur la reponse : le mot cherche y est souvent.
      return norm([x.question, x.texte ?? '', x.categorie ?? ''].join(' ')).includes(n);
    });
  }, [q, cat, questions]);

  return (
    <div className={className}>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]" />
        <input
          id={id}
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={placeholder}
          aria-label="Chercher dans la foire aux questions"
          aria-controls={`${id}-liste`}
          className="w-full rounded-xl border border-[color:var(--st-filet,rgba(255,255,255,.12))] bg-[color:var(--st-voile,rgba(255,255,255,.04))] py-2.5 pl-10 pr-3 text-sm text-[color:var(--st-ink,#fff)] placeholder:text-[color:var(--st-ink-faible,rgba(255,255,255,.4))] focus:border-violet-400/60 focus:outline-none"
        />
      </div>

      {categories.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {[null, ...categories].map((c) => (
            <button
              key={c ?? 'tout'}
              type="button"
              onClick={() => setCat(c)}
              aria-pressed={cat === c}
              className={cn(
                'rounded-full border px-3 py-1 text-[12.5px] transition-colors',
                cat === c ? 'border-violet-400/50 bg-violet-500/20 text-[color:var(--st-ink,#fff)]' : 'border-[color:var(--st-filet,rgba(255,255,255,.12))] bg-[color:var(--st-voile,rgba(255,255,255,.04))] text-[color:var(--st-ink-doux,rgba(255,255,255,.62))] hover:text-[color:var(--st-ink,#fff)]',
              )}
            >
              {c ?? 'Tout'}
            </button>
          ))}
        </div>
      )}

      {/* Sans annonce, filtrer ne produit aucun retour pour qui n'y voit pas. */}
      <p aria-live="polite" className="mt-4 text-[12.5px] text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">
        {resultats.length === 0
          ? `Aucune question pour « ${q} »`
          : `${resultats.length} question${resultats.length > 1 ? 's' : ''}`}
      </p>

      <div id={`${id}-liste`} className="mt-2 divide-y divide-[color:var(--st-filet,rgba(255,255,255,.12))] border-y border-[color:var(--st-filet,rgba(255,255,255,.12))]">
        {resultats.map((x) => (
          <details key={x.cle} className="group">
            <summary className="flex cursor-pointer list-none items-center gap-3 py-4 text-[14px] font-medium text-[color:var(--st-ink-doux,rgba(255,255,255,.62))] marker:content-none hover:text-[color:var(--st-ink,#fff)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400">
              <span
                aria-hidden
                className="grid size-5 shrink-0 place-items-center rounded border border-[color:var(--st-filet,rgba(255,255,255,.12))] text-[13px] leading-none text-[color:var(--st-ink-doux,rgba(255,255,255,.62))] transition-transform group-open:rotate-45 motion-reduce:transition-none"
              >
                +
              </span>
              <span className="min-w-0 flex-1">{x.question}</span>
              {x.categorie && !cat && (
                <span className="shrink-0 rounded-full bg-[color:var(--st-voile,rgba(255,255,255,.04))] px-2 py-0.5 text-[11px] text-[color:var(--st-ink-faible,rgba(255,255,255,.4))]">{x.categorie}</span>
              )}
            </summary>
            <div className="pb-5 pl-8 pr-2 text-[13.5px] leading-relaxed text-[color:var(--st-ink-doux,rgba(255,255,255,.62))]">{x.reponse}</div>
          </details>
        ))}
      </div>
    </div>
  );
}
