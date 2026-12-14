/*
 * @id     cmscore.registry_components_theme_toggle
 * @do     definir_types_theme
 * @role   donnee
 * @layer  ui
 * @human  client — module « theme-toggle ».
 */
import { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Bascule de thème — clair, sombre, système.
 *
 * **Trois états, pas deux.** Une bascule binaire oblige à choisir un thème une
 * fois pour toutes ; « système » suit le réglage du téléphone, qui change tout
 * seul le soir. C'est le choix par défaut, et celui que la plupart des gens
 * gardent.
 *
 * Ce que le composant ne peut pas résoudre seul : **le clignotement au
 * chargement**. Quand React s'exécute, la page est déjà peinte en clair. Le seul
 * remède est un petit script en tête de `<head>`, avant le premier rendu —
 * `scriptTheme` en donne le texte exact.
 *
 * C'est un groupe de radios, pas trois boutons : les flèches parcourent le
 * groupe et le lecteur d'écran annonce « 2 sur 3 ». Une rangée de boutons aurait
 * la même allure et aucune de ces propriétés.
 */

export type Theme = 'clair' | 'sombre' | 'systeme';

const CLE = 'st-theme';

/**
 * À coller dans le `<head>`, avant tout rendu.
 *
 * Il lit la préférence et pose l'attribut sur `<html>` pendant l'analyse du
 * document, donc avant la première peinture. Sans lui, une page à thème sombre
 * apparaît blanche pendant une image.
 */
export const scriptTheme = `(function(){try{
  var t=localStorage.getItem('${CLE}')||'systeme';
  var s=t==='systeme'?(matchMedia('(prefers-color-scheme: dark)').matches?'sombre':'clair'):t;
  document.documentElement.dataset.theme=s;
}catch(e){}})()`;

export function appliquerTheme(t: Theme) {
  const resolu = t === 'systeme'
    ? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'sombre' : 'clair')
    : t;
  document.documentElement.dataset.theme = resolu;
  try { localStorage.setItem(CLE, t); } catch { /* navigation privée */ }
}

export function ThemeToggle({ className }: { className?: string }) {
  const [theme, setTheme] = useState<Theme>('systeme');

  useEffect(() => {
    try {
      const enregistre = localStorage.getItem(CLE) as Theme | null;
      if (enregistre) setTheme(enregistre);
    } catch { /* navigation privée */ }
  }, []);

  // En mode « systeme », on suit les changements en direct : le telephone
  // bascule tout seul au coucher du soleil.
  useEffect(() => {
    if (theme !== 'systeme') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const suivre = () => appliquerTheme('systeme');
    mq.addEventListener('change', suivre);
    return () => mq.removeEventListener('change', suivre);
  }, [theme]);

  const choisir = (t: Theme) => { setTheme(t); appliquerTheme(t); };

  const options: { valeur: Theme; libelle: string; icone: React.ReactNode }[] = [
    { valeur: 'clair', libelle: 'Clair', icone: <Sun className="size-3.5" /> },
    { valeur: 'sombre', libelle: 'Sombre', icone: <Moon className="size-3.5" /> },
    { valeur: 'systeme', libelle: 'Système', icone: <Monitor className="size-3.5" /> },
  ];

  return (
    <fieldset className={cn('inline-flex', className)}>
      <legend className="sr-only">Thème de l’interface</legend>
      <div className="flex gap-0.5 rounded-full border border-white/12 bg-white/5 p-0.5">
        {options.map((o) => (
          <label
            key={o.valeur}
            title={o.libelle}
            className={cn(
              'grid size-8 cursor-pointer place-items-center rounded-full transition-colors',
              'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-violet-400',
              theme === o.valeur ? 'bg-white/12 text-white' : 'text-white/45 hover:text-white/80',
            )}
          >
            <input
              type="radio"
              name="st-theme"
              value={o.valeur}
              checked={theme === o.valeur}
              onChange={() => choisir(o.valeur)}
              className="sr-only"
            />
            {o.icone}
            <span className="sr-only">{o.libelle}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}
