/*
 * @id     cmscore.registry_components_avatar_stack
 * @do     avatar_stack
 * @role   donnee
 * @layer  ui
 * @human  client — module « avatar-stack ».
 */
import { cn } from '@/lib/cn';

/**
 * Pile d'avatars.
 *
 * Le motif « qui participe » des outils collaboratifs. Deux choses le
 * distinguent d'une simple rangée d'images qui se chevauchent.
 *
 * **La liste est annoncée une fois, pas N fois.** Chaque pastille est décorative
 * et le groupe porte un libellé complet : « Ana, Bruno, Chloé et 4 autres ».
 * Sept avatars annoncés un par un noient l'information qu'ils portent.
 *
 * **L'ordre de superposition est inversé.** Sans cela, le dernier avatar passe
 * au-dessus du précédent, et le compteur « +4 » se retrouve dessous — donc à
 * moitié caché, exactement là où l'œil le cherche.
 */

const TEINTES = ['#8b5cf6', '#06b6d4', '#10b981', '#f59e0b', '#ec4899', '#3b82f6'];

const initiales = (nom: string) =>
  nom.trim().split(/\s+/).slice(0, 2).map((m) => m[0]?.toUpperCase() ?? '').join('');

const teinte = (nom: string) => {
  let h = 0;
  for (let i = 0; i < nom.length; i++) h = (h * 31 + nom.charCodeAt(i)) >>> 0;
  return TEINTES[h % TEINTES.length]!;
};

export function AvatarStack({
  personnes,
  max = 4,
  taille = 32,
  className,
}: {
  personnes: { nom: string; src?: string }[];
  max?: number;
  taille?: number;
  className?: string;
}) {
  const visibles = personnes.slice(0, max);
  const reste = personnes.length - visibles.length;

  const libelle = personnes.length === 0
    ? 'Personne'
    : `${visibles.map((p) => p.nom).join(', ')}${reste > 0 ? ` et ${reste} autre${reste > 1 ? 's' : ''}` : ''}`;

  return (
    <span role="img" aria-label={libelle} className={cn('inline-flex items-center', className)}>
      {visibles.map((p, i) => (
        <span
          key={`${p.nom}-${i}`}
          aria-hidden
          // z-index decroissant : le compteur « +N » reste au-dessus.
          style={{
            width: taille,
            height: taille,
            marginLeft: i === 0 ? 0 : -taille * 0.3,
            zIndex: visibles.length - i,
            background: p.src ? undefined : teinte(p.nom),
            fontSize: taille * 0.36,
          }}
          className="grid shrink-0 place-items-center overflow-hidden rounded-full font-semibold text-[color:var(--st-ink,#fff)] ring-2 ring-[color:var(--st-fond,#07080f)]"
        >
          {p.src ? <img src={p.src} alt="" className="size-full object-cover" /> : initiales(p.nom)}
        </span>
      ))}

      {reste > 0 && (
        <span
          aria-hidden
          style={{ width: taille, height: taille, marginLeft: -taille * 0.3, fontSize: taille * 0.34 }}
          className="grid shrink-0 place-items-center rounded-full bg-[color:var(--st-voile,rgba(255,255,255,.04))] font-semibold tabular-nums text-[color:var(--st-ink-doux,rgba(255,255,255,.62))] ring-2 ring-[color:var(--st-fond,#07080f)]"
        >
          +{reste}
        </span>
      )}
    </span>
  );
}
