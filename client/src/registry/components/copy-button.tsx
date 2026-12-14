/*
 * @id     cmscore.registry_components_copy_button
 * @do     afficher_composant
 * @role   composant
 * @layer  ui
 * @human  Registre de composants : « copy-button ».
 */
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Bouton « copier », avec retour visuel.
 *
 * `navigator.clipboard` n'existe pas hors contexte securise (http:// simple) et
 * peut etre refuse par l'utilisateur. On traite donc l'echec au lieu de laisser
 * une promesse rejetee dans la console : le bouton affiche « échec » plutot que
 * de faire croire que la copie a eu lieu.
 */
export function CopyButton({
  texte,
  className,
  libelle,
  delai = 1600,
}: {
  texte: string;
  className?: string;
  /** Texte a cote de l'icone. Absent = bouton icone seul. */
  libelle?: string;
  delai?: number;
}) {
  const [etat, setEtat] = useState<'repos' | 'copie' | 'echec'>('repos');

  const copier = async () => {
    try {
      if (!navigator.clipboard) throw new Error('presse-papiers indisponible');
      await navigator.clipboard.writeText(texte);
      setEtat('copie');
    } catch {
      setEtat('echec');
    }
    setTimeout(() => setEtat('repos'), delai);
  };

  return (
    <button
      type="button"
      onClick={copier}
      aria-label={libelle ? undefined : 'Copier'}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-lg border border-white/12 px-2.5 py-1.5 text-[12.5px] text-white/60 transition-colors hover:bg-white/10 hover:text-white',
        className,
      )}
    >
      {etat === 'copie' ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
      {libelle && <span>{etat === 'copie' ? 'Copié' : etat === 'echec' ? 'Échec' : libelle}</span>}
    </button>
  );
}
