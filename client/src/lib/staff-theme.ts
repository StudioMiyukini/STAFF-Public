/*
 * @id     staff.ui.theme
 * @do     choisir_theme_staff
 * @role   interface
 * @layer  presentation
 * @human  Staff : thème clair / sombre de l'interface — suit la préférence du système, bascule manuelle mémorisée sur l'appareil (localStorage « staff-theme »).
 */
import { useCallback, useEffect, useState } from 'react';

export type ChoixTheme = 'auto' | 'clair' | 'sombre';
const CLE = 'staff-theme';
const REQUETE = '(prefers-color-scheme: dark)';

function lireChoix(): ChoixTheme {
  try { const v = localStorage.getItem(CLE); return v === 'clair' || v === 'sombre' ? v : 'auto'; } catch { return 'auto'; }
}
const systemeSombre = () => typeof window !== 'undefined' && !!window.matchMedia?.(REQUETE).matches;

/** `choix` = ce que l'utilisateur a demandé ; `effectif` = le thème appliqué (auto résolu par le système). */
export function useThemeStaff() {
  const [choix, setChoix] = useState<ChoixTheme>(lireChoix);
  const [sombreSys, setSombreSys] = useState(systemeSombre);
  useEffect(() => {
    const mq = window.matchMedia?.(REQUETE);
    if (!mq) return;
    const f = () => setSombreSys(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, []);
  const changer = useCallback((c: ChoixTheme) => {
    setChoix(c);
    try { if (c === 'auto') localStorage.removeItem(CLE); else localStorage.setItem(CLE, c); } catch { /* navigation privée */ }
  }, []);
  const effectif: 'clair' | 'sombre' = choix === 'auto' ? (sombreSys ? 'sombre' : 'clair') : choix;
  // Barre du navigateur mobile accordée au fond.
  useEffect(() => {
    const m = document.querySelector('meta[name="theme-color"]');
    if (m) m.setAttribute('content', effectif === 'sombre' ? '#1f1e1d' : '#f5f4ee');
  }, [effectif]);
  return { choix, effectif, changer };
}

export const LIBELLE_THEME: Record<ChoixTheme, string> = { auto: 'Système', clair: 'Clair', sombre: 'Sombre' };
export const SUIVANT_THEME: Record<ChoixTheme, ChoixTheme> = { auto: 'clair', clair: 'sombre', sombre: 'auto' };
