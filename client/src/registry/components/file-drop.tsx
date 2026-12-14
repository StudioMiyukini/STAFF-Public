/*
 * @id     cmscore.registry_components_file_drop
 * @do     file_drop
 * @role   donnee
 * @layer  ui
 * @human  client — module « file-drop ».
 */
import { useId, useRef, useState } from 'react';
import { FileText, Upload, X } from 'lucide-react';
import { cn } from '@/lib/cn';

/**
 * Zone de dépôt de fichiers.
 *
 * Le piège du glisser-déposer, et la raison pour laquelle tant de zones
 * clignotent : `dragleave` se déclenche aussi quand le pointeur passe sur un
 * **enfant** de la zone. Un compteur d'entrées et de sorties règle le problème
 * — on ne quitte réellement la zone que lorsqu'il retombe à zéro.
 *
 * Il faut aussi appeler `preventDefault` sur `dragover`, sans quoi le
 * navigateur refuse le dépôt et ouvre le fichier dans l'onglet. C'est le bogue
 * le plus fréquent du genre.
 *
 * Enfin : un déposoir **n'est pas** une commande accessible. Il double donc un
 * vrai `<input type="file">`, seul chemin praticable au clavier et sur
 * téléphone. Le glisser-déposer est un raccourci pour la souris, jamais l'unique
 * moyen.
 */

const poids = (o: number) => {
  if (o < 1024) return `${o} o`;
  if (o < 1024 * 1024) return `${(o / 1024).toFixed(0)} Ko`;
  return `${(o / 1024 / 1024).toFixed(1)} Mo`;
};

export function FileDrop({
  label,
  fichiers,
  onChange,
  accept,
  multiple = true,
  tailleMax,
  aide,
  className,
}: {
  label: string;
  fichiers: File[];
  onChange: (f: File[]) => void;
  accept?: string;
  multiple?: boolean;
  /** En octets. Les fichiers plus lourds sont refusés avec un message. */
  tailleMax?: number;
  aide?: string;
  className?: string;
}) {
  const id = useId();
  const champ = useRef<HTMLInputElement>(null);
  const compteur = useRef(0);
  const [survol, setSurvol] = useState(false);
  const [refus, setRefus] = useState<string | null>(null);

  const accepter = (liste: FileList | null) => {
    if (!liste) return;
    const entrants = Array.from(liste);
    const trop = tailleMax ? entrants.filter((f) => f.size > tailleMax) : [];
    const gardes = tailleMax ? entrants.filter((f) => f.size <= tailleMax) : entrants;
    setRefus(trop.length ? `${trop.length} fichier${trop.length > 1 ? 's' : ''} au-delà de ${poids(tailleMax!)}.` : null);
    onChange(multiple ? [...fichiers, ...gardes] : gardes.slice(0, 1));
  };

  return (
    <div className={cn('grid gap-2', className)}>
      <span className="text-[13px] font-medium text-white/80">{label}</span>

      <div
        onDragEnter={(e) => { e.preventDefault(); compteur.current += 1; setSurvol(true); }}
        onDragOver={(e) => e.preventDefault()}
        onDragLeave={() => { compteur.current -= 1; if (compteur.current <= 0) { compteur.current = 0; setSurvol(false); } }}
        onDrop={(e) => {
          e.preventDefault();
          compteur.current = 0;
          setSurvol(false);
          accepter(e.dataTransfer.files);
        }}
        className={cn(
          'grid place-items-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors',
          survol ? 'border-violet-400/70 bg-violet-500/10' : 'border-white/15 bg-white/[0.02]',
        )}
      >
        <Upload aria-hidden className={cn('size-6', survol ? 'text-violet-300' : 'text-white/35')} />
        <p className="mt-3 text-[13.5px] text-white/65">
          Glissez vos fichiers ici, ou{' '}
          {/* Le vrai chemin accessible : un input, pas seulement le deposoir. */}
          <label htmlFor={id} className="cursor-pointer rounded text-violet-300 underline underline-offset-2 focus-within:outline focus-within:outline-2 focus-within:outline-violet-400">
            parcourez
            <input
              id={id}
              ref={champ}
              type="file"
              accept={accept}
              multiple={multiple}
              onChange={(e) => { accepter(e.target.files); e.target.value = ''; }}
              className="sr-only"
            />
          </label>
        </p>
        {aide && <p className="mt-1 text-[12px] text-white/35">{aide}</p>}
      </div>

      {refus && <p role="alert" className="text-[12px] text-red-400">{refus}</p>}

      {fichiers.length > 0 && (
        <ul className="grid gap-1.5">
          {fichiers.map((f, i) => (
            <li key={`${f.name}-${i}`} className="flex items-center gap-2.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2">
              <FileText aria-hidden className="size-4 shrink-0 text-white/40" />
              <span className="min-w-0 flex-1 truncate text-[13px] text-white/80">{f.name}</span>
              <span className="shrink-0 text-[11.5px] tabular-nums text-white/35">{poids(f.size)}</span>
              <button
                type="button"
                aria-label={`Retirer ${f.name}`}
                onClick={() => onChange(fichiers.filter((_, n) => n !== i))}
                className="grid size-6 shrink-0 place-items-center rounded text-white/45 hover:bg-white/10 hover:text-white"
              >
                <X className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
