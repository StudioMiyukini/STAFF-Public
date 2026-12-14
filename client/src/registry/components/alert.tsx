/*
 * @id     cmscore.registry_components_alert
 * @do     definir_types_ton_alerte
 * @role   donnee
 * @layer  ui
 * @human  client — module « alert ».
 */
import { AlertTriangle, CheckCircle2, Info, XCircle } from 'lucide-react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type TonAlerte = 'info' | 'succes' | 'alerte' | 'erreur';

const TONS: Record<TonAlerte, { icone: ReactNode; cadre: string }> = {
  info: { icone: <Info className="size-4" />, cadre: 'border-sky-400/25 bg-sky-400/[0.07] text-sky-100' },
  succes: { icone: <CheckCircle2 className="size-4" />, cadre: 'border-emerald-400/25 bg-emerald-400/[0.07] text-emerald-100' },
  alerte: { icone: <AlertTriangle className="size-4" />, cadre: 'border-amber-400/25 bg-amber-400/[0.07] text-amber-100' },
  erreur: { icone: <XCircle className="size-4" />, cadre: 'border-red-400/25 bg-red-400/[0.07] text-red-100' },
};

/**
 * Encart d'information, dans le flux de la page.
 *
 * À ne pas confondre avec `toast` : celui-ci est **permanent et contextuel**,
 * placé là où l'information compte. Un toast passe et disparaît ; un
 * avertissement qui doit rester sous les yeux pendant qu'on remplit un
 * formulaire n'a rien à faire dans un toast.
 *
 * Le ton n'est jamais porté par la seule couleur : chaque ton a son icône.
 * Environ 8 % des hommes distinguent mal le rouge du vert — une bordure rouge
 * seule ne dit rien à l'un d'eux.
 */
export function Alert({
  ton = 'info',
  titre,
  children,
  action,
  className,
}: {
  ton?: TonAlerte;
  titre?: string;
  children?: ReactNode;
  action?: ReactNode;
  className?: string;
}) {
  const t = TONS[ton];
  return (
    <div
      role={ton === 'erreur' ? 'alert' : undefined}
      className={cn('flex items-start gap-3 rounded-xl border p-3.5 text-[13.5px]', t.cadre, className)}
    >
      <span aria-hidden className="mt-0.5 shrink-0 opacity-80">{t.icone}</span>
      <div className="min-w-0 flex-1">
        {titre && <p className="font-semibold">{titre}</p>}
        {children && <div className={cn('leading-relaxed opacity-85', titre && 'mt-1')}>{children}</div>}
        {action && <div className="mt-2.5">{action}</div>}
      </div>
    </div>
  );
}
