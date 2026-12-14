/*
 * @id     cmscore.registry_components_switch
 * @do     afficher_composant
 * @role   composant
 * @layer  ui
 * @human  Registre de composants : « switch ».
 */
import { cn } from '@/lib/cn';

/**
 * Interrupteur.
 *
 * Ecrit sur un `<button role="switch">` et non sur une case a cocher deguisee :
 * `aria-checked` porte l'etat, la barre d'espace et l'entree fonctionnent
 * gratuitement, et le focus reste visible. Une `<div>` avec un `onClick` — la
 * version la plus repandue — n'est ni atteignable au clavier ni annoncee.
 *
 * La zone cliquable fait 44 px de haut meme quand le rail en fait 24 : sous
 * cette taille, la cible est trop petite pour un pouce.
 */
export function Switch({
  actif,
  onChange,
  label,
  disabled,
  className,
}: {
  actif: boolean;
  onChange: (v: boolean) => void;
  /** Obligatoire : un interrupteur sans libelle n'est pas annonçable. */
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={actif}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!actif)}
      className={cn(
        'group inline-flex min-h-11 items-center gap-3 disabled:cursor-not-allowed disabled:opacity-50',
        className,
      )}
    >
      <span
        className={cn(
          'relative h-6 w-11 shrink-0 rounded-full transition-colors',
          'group-focus-visible:ring-2 group-focus-visible:ring-violet-400/60 group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-[#07080f]',
          actif ? 'bg-violet-500' : 'bg-white/15',
        )}
      >
        <span
          className={cn(
            'absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform',
            actif ? 'translate-x-[1.375rem]' : 'translate-x-0.5',
          )}
        />
      </span>
      <span className="text-[14px] text-white/80">{label}</span>
    </button>
  );
}
