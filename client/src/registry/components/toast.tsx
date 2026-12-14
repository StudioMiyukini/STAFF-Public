/*
 * @id     cmscore.registry_components_toast
 * @do     definir_types_ton_toast
 * @role   donnee
 * @layer  ui
 * @human  client — module « toast ».
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AlertTriangle, Check, Info, X, XCircle } from 'lucide-react';
import { cn } from '@/lib/cn';

export type TonToast = 'info' | 'succes' | 'alerte' | 'erreur';

export interface Toast {
  id: string;
  titre: string;
  detail?: string;
  ton?: TonToast;
  /** Millisecondes avant disparition. 0 = reste jusqu'au clic. */
  duree?: number;
  action?: { libelle: string; onClick: () => void };
}

interface Api {
  pousser: (t: Omit<Toast, 'id'>) => string;
  fermer: (id: string) => void;
}

const Contexte = createContext<Api | null>(null);

/** Hook d'appel : `const { pousser } = useToast()`. */
export function useToast(): Api {
  const api = useContext(Contexte);
  if (!api) throw new Error('useToast doit être utilisé dans <ToastProvider>');
  return api;
}

const TONS: Record<TonToast, { icone: ReactNode; classe: string }> = {
  info: { icone: <Info className="size-4" />, classe: 'border-sky-400/30 text-sky-200' },
  succes: { icone: <Check className="size-4" />, classe: 'border-emerald-400/30 text-emerald-200' },
  alerte: { icone: <AlertTriangle className="size-4" />, classe: 'border-amber-400/30 text-amber-200' },
  erreur: { icone: <XCircle className="size-4" />, classe: 'border-red-400/30 text-red-200' },
};

/**
 * Notifications empilées.
 *
 * Deux points d'accessibilité que la plupart des implémentations manquent :
 *
 *   • la région est `aria-live="polite"` et **existe déjà dans le DOM** avant
 *     le premier message. Une région insérée en même temps que son contenu
 *     n'est pas annoncée : le lecteur d'écran ne surveillait rien.
 *   • une erreur passe en `role="alert"` (assertif) — elle interrompt, là où
 *     une confirmation attend poliment la fin de la phrase en cours.
 *
 * Le minuteur se met en pause au survol et au focus : un message qui disparaît
 * pendant qu'on le lit, ou pendant qu'on vise son bouton, est un message perdu.
 */
export function ToastProvider({ children, max = 4 }: { children: ReactNode; max?: number }) {
  const [liste, setListe] = useState<Toast[]>([]);
  const compteur = useRef(0);

  const fermer = useCallback((id: string) => setListe((l) => l.filter((t) => t.id !== id)), []);

  const pousser = useCallback((t: Omit<Toast, 'id'>) => {
    const id = `toast-${++compteur.current}`;
    // Les plus anciens tombent quand la pile déborde : dix messages superposés
    // ne s'adressent plus à personne.
    setListe((l) => [...l, { ...t, id }].slice(-max));
    return id;
  }, [max]);

  const api = useMemo(() => ({ pousser, fermer }), [pousser, fermer]);

  return (
    <Contexte.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-[80] flex flex-col items-center gap-2 p-4 sm:inset-x-auto sm:right-0 sm:items-end"
      >
        {liste.map((t) => <Ligne key={t.id} toast={t} onClose={() => fermer(t.id)} />)}
      </div>
    </Contexte.Provider>
  );
}

function Ligne({ toast, onClose }: { toast: Toast; onClose: () => void }) {
  const [pause, setPause] = useState(false);
  const duree = toast.duree ?? 5000;
  const ton = TONS[toast.ton ?? 'info'];

  useEffect(() => {
    if (duree <= 0 || pause) return;
    const t = setTimeout(onClose, duree);
    return () => clearTimeout(t);
  }, [duree, pause, onClose]);

  return (
    <div
      role={toast.ton === 'erreur' ? 'alert' : 'status'}
      onMouseEnter={() => setPause(true)}
      onMouseLeave={() => setPause(false)}
      onFocus={() => setPause(true)}
      onBlur={() => setPause(false)}
      className={cn(
        'pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border bg-[#0d0f1a]/95 p-3.5 shadow-2xl backdrop-blur',
        'animate-in slide-in-from-bottom-2 fade-in',
        ton.classe,
      )}
    >
      <span className="mt-0.5 shrink-0">{ton.icone}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-medium text-white">{toast.titre}</p>
        {toast.detail && <p className="mt-0.5 text-[12.5px] leading-relaxed text-white/60">{toast.detail}</p>}
        {toast.action && (
          <button
            type="button"
            onClick={() => { toast.action?.onClick(); onClose(); }}
            className="mt-2 rounded-md border border-white/15 px-2 py-1 text-[12px] text-white/80 hover:bg-white/10"
          >
            {toast.action.libelle}
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Fermer la notification"
        className="grid size-6 shrink-0 place-items-center rounded text-white/40 hover:bg-white/10 hover:text-white"
      >
        <X className="size-3.5" />
      </button>
    </div>
  );
}
