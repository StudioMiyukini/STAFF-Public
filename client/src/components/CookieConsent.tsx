/*
 * @id     cmscore.comp_cookie_consent
 * @do     afficher_banniere_consentement
 * @role   securite
 * @layer  ui
 * @human  Bannière de consentement cookies (RGPD) : accepter, refuser ou personnaliser analytics/marketing ; ne réapparaît plus une fois le choix fait.
 */
import { useState } from 'react';
import { Cookie, X } from 'lucide-react';
import { useConsent, setConsent } from '@/lib/consent';
import { cn } from '@/lib/cn';

export function CookieConsent() {
  const { needsChoice } = useConsent();
  const [custom, setCustom] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  if (!needsChoice) return null;

  return (
    <div
      role="dialog"
      aria-live="polite"
      aria-label="Consentement aux cookies"
      className="fixed inset-x-0 bottom-0 z-[100] p-3 sm:p-4"
    >
      <div className="mx-auto max-w-3xl rounded-2xl border border-black/10 bg-white/95 p-4 shadow-lg backdrop-blur dark:border-white/10 dark:bg-neutral-900/95 sm:p-5">
        <div className="flex items-start gap-3">
          <Cookie className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
          <div className="flex-1">
            <p className="text-sm text-neutral-800 dark:text-neutral-100">
              Nous utilisons des cookies nécessaires au fonctionnement du site. Avec votre accord,
              nous ajoutons des mesures d'audience et, le cas échéant, du contenu marketing.
            </p>

            {custom && (
              <div className="mt-3 grid gap-2">
                <label className="flex items-center gap-3 rounded-lg bg-neutral-100 px-3 py-2 text-sm dark:bg-neutral-800">
                  <input type="checkbox" checked disabled className="size-4 accent-neutral-500" />
                  <span className="flex-1"><b>Nécessaires</b> — indispensables, toujours actifs.</span>
                </label>
                <label className="flex cursor-pointer items-center gap-3 rounded-lg bg-neutral-100 px-3 py-2 text-sm dark:bg-neutral-800">
                  <input type="checkbox" checked={analytics} onChange={e => setAnalytics(e.target.checked)} className="size-4 accent-amber-600" />
                  <span className="flex-1"><b>Mesure d'audience</b> — statistiques de visite anonymisées.</span>
                </label>
                <label className="flex cursor-pointer items-center gap-3 rounded-lg bg-neutral-100 px-3 py-2 text-sm dark:bg-neutral-800">
                  <input type="checkbox" checked={marketing} onChange={e => setMarketing(e.target.checked)} className="size-4 accent-amber-600" />
                  <span className="flex-1"><b>Marketing</b> — contenus et campagnes personnalisés.</span>
                </label>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                onClick={() => setConsent({ analytics: true, marketing: true })}
                className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white hover:bg-neutral-700 dark:bg-white dark:text-neutral-900 dark:hover:bg-neutral-200"
              >
                Tout accepter
              </button>
              {custom ? (
                <button
                  onClick={() => setConsent({ analytics, marketing })}
                  className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
                >
                  Enregistrer mes choix
                </button>
              ) : (
                <button
                  onClick={() => setCustom(true)}
                  className="rounded-lg border border-neutral-300 px-4 py-2 text-sm font-medium hover:bg-neutral-100 dark:border-neutral-600 dark:hover:bg-neutral-800"
                >
                  Personnaliser
                </button>
              )}
              <button
                onClick={() => setConsent({ analytics: false, marketing: false })}
                className={cn('rounded-lg px-4 py-2 text-sm font-medium text-neutral-500 hover:text-neutral-800 dark:hover:text-neutral-200')}
              >
                Refuser
              </button>
            </div>
          </div>
          <button
            onClick={() => setConsent({ analytics: false, marketing: false })}
            aria-label="Fermer et refuser"
            className="rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800"
          >
            <X className="size-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
