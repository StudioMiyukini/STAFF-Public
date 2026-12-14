/*
 * @id     cmscore.registry_components_command_palette
 * @do     definir_types_commande
 * @role   donnee
 * @layer  ui
 * @human  client — module « command-palette ».
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface Commande {
  cle: string;
  libelle: string;
  /** Regroupe les commandes sous un intertitre. */
  groupe?: string;
  /** Mots supplémentaires pour la recherche : personne ne tape l'intitulé exact. */
  alias?: string[];
  icone?: React.ReactNode;
  onExecuter: () => void;
}

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/**
 * Palette de commandes, ouverte par Ctrl/⌘ + K.
 *
 * Trois choix qui font la différence entre une palette agréable et une qui
 * agace :
 *
 *   • **les alias**. Personne ne tape « Basculer le thème » ; on tape « dark »,
 *     « sombre », « nuit ». Sans champ d'alias, la recherche ne trouve que ce
 *     dont on se souvient déjà — et alors la palette ne sert à rien.
 *   • **la sélection revient en tête à chaque frappe**. Sinon l'index reste sur
 *     une ligne qui a disparu du filtre, et Entrée exécute autre chose que ce
 *     qui est surligné.
 *   • **le défilement suit le clavier** (`scrollIntoView` au plus court), sans
 *     quoi la sélection sort de l'écran dès la cinquième flèche.
 *
 * `aria-activedescendant` porte la sélection : le champ garde le focus — il
 * faut pouvoir continuer à taper — pendant que le lecteur d'écran annonce la
 * ligne visée.
 */
export function CommandPalette({
  commandes,
  ouvert,
  onOuvert,
  placeholder = 'Chercher une commande…',
}: {
  commandes: Commande[];
  ouvert: boolean;
  onOuvert: (v: boolean) => void;
  placeholder?: string;
}) {
  const [q, setQ] = useState('');
  const [i, setI] = useState(0);
  const champ = useRef<HTMLInputElement>(null);
  const liste = useRef<HTMLDivElement>(null);

  // Le raccourci est global : c'est tout l'intérêt d'une palette.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        onOuvert(!ouvert);
      }
      if (e.key === 'Escape' && ouvert) onOuvert(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ouvert, onOuvert]);

  useEffect(() => {
    if (ouvert) { setQ(''); setI(0); setTimeout(() => champ.current?.focus(), 20); }
  }, [ouvert]);

  const resultats = useMemo(() => {
    const nq = norm(q.trim());
    if (!nq) return commandes;
    return commandes.filter((c) => norm([c.libelle, c.groupe ?? '', (c.alias ?? []).join(' ')].join(' ')).includes(nq));
  }, [q, commandes]);

  // La sélection ne doit jamais pointer hors de la liste filtrée.
  useEffect(() => { setI(0); }, [q]);

  useEffect(() => {
    liste.current?.querySelector('[data-actif="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [i, resultats.length]);

  if (!ouvert) return null;

  const groupes = [...new Set(resultats.map((c) => c.groupe ?? ''))];

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center p-4 pt-[12vh]">
      <div className="absolute inset-0 bg-black/65 backdrop-blur-sm" onClick={() => onOuvert(false)} />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Palette de commandes"
        className="relative w-full max-w-lg overflow-hidden rounded-2xl border border-white/12 bg-[#0d0f1a] shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-white/10 px-4">
          <Search aria-hidden className="size-4 shrink-0 text-white/35" />
          <input
            ref={champ}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={placeholder}
            aria-label={placeholder}
            role="combobox"
            aria-expanded
            aria-controls="palette-liste"
            aria-activedescendant={resultats[i] ? `palette-${resultats[i]!.cle}` : undefined}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') { e.preventDefault(); setI((n) => Math.min(n + 1, resultats.length - 1)); }
              if (e.key === 'ArrowUp') { e.preventDefault(); setI((n) => Math.max(n - 1, 0)); }
              if (e.key === 'Enter') {
                e.preventDefault();
                const c = resultats[i];
                if (c) { c.onExecuter(); onOuvert(false); }
              }
            }}
            className="min-h-12 flex-1 bg-transparent text-[14px] text-white placeholder:text-white/30 focus:outline-none"
          />
          <kbd className="hidden shrink-0 rounded border border-white/15 px-1.5 py-0.5 font-mono text-[10.5px] text-white/40 sm:block">échap</kbd>
        </div>

        <div ref={liste} id="palette-liste" role="listbox" aria-label="Commandes" className="max-h-80 overflow-y-auto p-2">
          {resultats.length === 0 && (
            <p className="px-3 py-6 text-center text-[13px] text-white/40">Aucune commande pour « {q} ».</p>
          )}

          {groupes.map((g) => (
            <div key={g || 'sans-groupe'}>
              {g && <p className="px-3 pb-1 pt-3 text-[11px] uppercase tracking-wide text-white/30">{g}</p>}
              {resultats.filter((c) => (c.groupe ?? '') === g).map((c) => {
                const rang = resultats.indexOf(c);
                const actif = rang === i;
                return (
                  <div
                    key={c.cle}
                    id={`palette-${c.cle}`}
                    role="option"
                    aria-selected={actif}
                    data-actif={actif}
                    onMouseEnter={() => setI(rang)}
                    onClick={() => { c.onExecuter(); onOuvert(false); }}
                    className={cn(
                      'flex min-h-10 cursor-pointer items-center gap-3 rounded-lg px-3 text-[13.5px]',
                      actif ? 'bg-violet-500/20 text-white' : 'text-white/70',
                    )}
                  >
                    {c.icone && <span className="shrink-0 text-white/45">{c.icone}</span>}
                    <span className="min-w-0 flex-1 truncate">{c.libelle}</span>
                    {actif && <CornerDownLeft aria-hidden className="size-3.5 shrink-0 text-white/35" />}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
