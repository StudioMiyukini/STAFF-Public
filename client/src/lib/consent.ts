/*
 * @id     cmscore.lib_consent
 * @do     gerer_consentement_cookies
 * @role   securite
 * @layer  outil
 * @human  Consentement RGPD : lit/écrit le choix de l'utilisateur (nécessaires, analytics, marketing) et le partage à l'app.
 */
import { useEffect, useState } from 'react';

export type ConsentCategory = 'analytics' | 'marketing';
export interface Consent {
  necessary: true;
  analytics: boolean;
  marketing: boolean;
  ts: string;
}

const KEY = 'cms-cookie-consent';
const EVT = 'cms:consent';

/** Lit le consentement stocké, ou null si l'utilisateur n'a pas encore choisi. */
export function getConsent(): Consent | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const c = JSON.parse(raw);
    return { necessary: true, analytics: !!c.analytics, marketing: !!c.marketing, ts: String(c.ts || '') };
  } catch { return null; }
}

/** Enregistre le choix et notifie l'app (sans recharger la page). */
export function setConsent(c: { analytics: boolean; marketing: boolean }): void {
  const value: Consent = { necessary: true, analytics: c.analytics, marketing: c.marketing, ts: new Date().toISOString() };
  try { localStorage.setItem(KEY, JSON.stringify(value)); } catch { /* stockage indisponible */ }
  window.dispatchEvent(new CustomEvent(EVT, { detail: value }));
}

/** Vrai si une catégorie non essentielle a été autorisée (à vérifier avant de charger un traceur). */
export function hasConsent(cat: ConsentCategory): boolean {
  return !!getConsent()?.[cat];
}

/** Hook : [consentement, needsChoice]. needsChoice = l'utilisateur n'a pas encore répondu. */
export function useConsent(): { consent: Consent | null; needsChoice: boolean } {
  const [consent, setState] = useState<Consent | null>(() => getConsent());
  useEffect(() => {
    const onEvt = () => setState(getConsent());
    window.addEventListener(EVT, onEvt);
    window.addEventListener('storage', onEvt);
    return () => { window.removeEventListener(EVT, onEvt); window.removeEventListener('storage', onEvt); };
  }, []);
  return { consent, needsChoice: consent === null };
}
