/*
 * @id     cmscore.registry_components_kbd
 * @do     kbd
 * @role   donnee
 * @layer  ui
 * @human  client — module « kbd ».
 */
import { useEffect, useMemo, useState } from 'react';
import { cn } from '@/lib/cn';

/**
 * Touches de raccourci, et le crochet qui les écoute.
 *
 * **Le raccourci s'écrit une fois.** Le même littéral — « mod+k » — sert à
 * l'affichage et à l'écoute. C'est la seule façon d'éviter la dérive classique :
 * l'aide qui annonce Ctrl+K alors que le code écoute Ctrl+J.
 *
 * **`mod` s'affiche selon la machine.** ⌘ sur Mac, Ctrl ailleurs. Afficher
 * Ctrl à un utilisateur de Mac est un signal net que personne n'a testé.
 *
 * **L'écoute ignore les champs de saisie.** Un raccourci à une seule lettre qui
 * se déclenche pendant qu'on tape rend un formulaire inutilisable — c'est le
 * bogue le plus courant de ce motif.
 */

const estMac = () =>
  typeof navigator !== 'undefined' && /mac|iphone|ipad/i.test(navigator.platform || navigator.userAgent);

const AFFICHAGE: Record<string, { mac: string; autre: string }> = {
  mod: { mac: '⌘', autre: 'Ctrl' },
  ctrl: { mac: '⌃', autre: 'Ctrl' },
  alt: { mac: '⌥', autre: 'Alt' },
  shift: { mac: '⇧', autre: 'Maj' },
  enter: { mac: '↵', autre: 'Entrée' },
  escape: { mac: 'Échap', autre: 'Échap' },
  space: { mac: '␣', autre: 'Espace' },
  backspace: { mac: '⌫', autre: 'Retour' },
  arrowup: { mac: '↑', autre: '↑' },
  arrowdown: { mac: '↓', autre: '↓' },
};

/** Nom prononçable, pour le libellé accessible. */
const PRONONCE: Record<string, string> = {
  mod: 'Commande', ctrl: 'Contrôle', alt: 'Alt', shift: 'Majuscule',
  enter: 'Entrée', escape: 'Échap', space: 'Espace', backspace: 'Retour arrière',
};

export function Kbd({
  touches,
  className,
}: {
  /** Par exemple « mod+k », « shift+?, » ou simplement « Échap ». */
  touches: string;
  className?: string;
}) {
  const [mac, setMac] = useState(false);
  useEffect(() => setMac(estMac()), []);

  const parts = touches.split('+').map((t) => t.trim());
  const rendu = parts.map((t) => {
    const a = AFFICHAGE[t.toLowerCase()];
    return a ? (mac ? a.mac : a.autre) : t.toUpperCase();
  });
  const dit = parts.map((t) => PRONONCE[t.toLowerCase()] ?? t.toUpperCase()).join(' plus ');

  return (
    <span className={cn('inline-flex items-center gap-1', className)}>
      <span className="sr-only">Raccourci : {dit}</span>
      {rendu.map((t, i) => (
        <kbd
          key={`${t}-${i}`}
          aria-hidden
          className="grid min-w-[1.65em] place-items-center rounded-[5px] border border-white/15 border-b-white/25 bg-white/8 px-1.5 py-0.5 font-sans text-[11.5px] font-medium leading-normal text-white/70"
        >
          {t}
        </kbd>
      ))}
    </span>
  );
}

/**
 * Écoute le même littéral que celui affiché.
 *
 * `mod` se résout en ⌘ sur Mac et Ctrl ailleurs. L'écoute est ignorée quand le
 * focus est dans un champ, sauf si le raccourci comporte un modificateur.
 */
export function useShortcut(touches: string, action: () => void, actif = true) {
  const cible = useMemo(() => {
    const p = touches.toLowerCase().split('+').map((t) => t.trim());
    return {
      mod: p.includes('mod'),
      ctrl: p.includes('ctrl'),
      alt: p.includes('alt'),
      shift: p.includes('shift'),
      touche: p.filter((t) => !['mod', 'ctrl', 'alt', 'shift'].includes(t))[0] ?? '',
    };
  }, [touches]);

  useEffect(() => {
    if (!actif) return;
    const surTouche = (e: KeyboardEvent) => {
      const dansChamp = (e.target as HTMLElement | null)?.closest('input, textarea, select, [contenteditable="true"]');
      const avecModificateur = cible.mod || cible.ctrl || cible.alt;
      if (dansChamp && !avecModificateur) return;

      const mod = estMac() ? e.metaKey : e.ctrlKey;
      if (cible.mod && !mod) return;
      if (cible.ctrl && !e.ctrlKey) return;
      if (cible.alt && !e.altKey) return;
      if (cible.shift && !e.shiftKey) return;
      if (e.key.toLowerCase() !== cible.touche) return;

      e.preventDefault();
      action();
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  }, [cible, action, actif]);
}
