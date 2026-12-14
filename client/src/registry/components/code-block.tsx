/*
 * @id     cmscore.registry_components_code_block
 * @do     code_block
 * @role   donnee
 * @layer  ui
 * @human  client — module « code-block ».
 */
import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Bloc de code, avec copie et numéros de ligne optionnels.
 *
 * Pas de coloration syntaxique : elle demanderait une bibliothèque de plusieurs
 * centaines de kilo-octets pour un gain esthétique. Ce bloc mise sur ce qui sert
 * réellement — une police à chasse fixe, un défilement horizontal propre, et un
 * bouton de copie qui marche.
 *
 * Le contenu passe par `<pre><code>` et jamais par `dangerouslySetInnerHTML` :
 * afficher du code venant d'ailleurs en HTML brut est une injection en
 * puissance, et c'est pourtant ce que font beaucoup de blocs « colorés ».
 */
export function CodeBlock({
  code,
  langue,
  fichier,
  lignes = false,
  className,
}: {
  code: string;
  /** Affiché dans l'en-tête, sans effet sur le rendu. */
  langue?: string;
  fichier?: string;
  lignes?: boolean;
  className?: string;
}) {
  const [copie, setCopie] = useState(false);
  const tableau = code.replace(/\n$/, '').split('\n');

  return (
    <div className={cn('overflow-hidden rounded-xl border border-white/10 bg-black/40', className)}>
      {(fichier || langue) && (
        <div className="flex items-center gap-2 border-b border-white/10 px-3 py-2">
          {fichier && <span className="font-mono text-[11.5px] text-white/60">{fichier}</span>}
          {langue && (
            <span className="rounded border border-white/12 px-1.5 py-0.5 font-mono text-[10.5px] uppercase text-white/40">
              {langue}
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(code)
                .then(() => { setCopie(true); setTimeout(() => setCopie(false), 1600); })
                .catch(() => { /* presse-papiers indisponible hors contexte sécurisé */ });
            }}
            aria-label="Copier le code"
            className="ml-auto grid size-7 place-items-center rounded text-white/45 transition-colors hover:bg-white/10 hover:text-white"
          >
            {copie ? <Check className="size-3.5 text-emerald-400" /> : <Copy className="size-3.5" />}
          </button>
        </div>
      )}
      <pre className="overflow-x-auto p-3.5 font-mono text-[12.5px] leading-relaxed text-white/80">
        <code>
          {lignes
            ? tableau.map((l, i) => (
              <span key={i} className="grid grid-cols-[2.2rem_1fr]">
                <span aria-hidden className="select-none text-white/20">{i + 1}</span>
                <span>{l || ' '}</span>
              </span>
            ))
            : code}
        </code>
      </pre>
    </div>
  );
}
