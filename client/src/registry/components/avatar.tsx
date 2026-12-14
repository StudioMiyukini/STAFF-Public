/*
 * @id     cmscore.registry_components_avatar
 * @do     avatar
 * @role   donnee
 * @layer  ui
 * @human  client — module « avatar ».
 */
import { useState } from 'react';
import { cn } from '@/lib/cn';

/** Initiales d'un nom : « Van Jean NGUYEN » donne « VN ». */
function initiales(nom: string): string {
  const mots = nom.trim().split(/\s+/).filter(Boolean);
  if (mots.length === 0) return '?';
  if (mots.length === 1) return mots[0]!.slice(0, 2).toUpperCase();
  return (mots[0]![0]! + mots[mots.length - 1]![0]!).toUpperCase();
}

/** Teinte stable derivee du nom : la meme personne garde sa couleur partout. */
function teinte(nom: string): number {
  let h = 0;
  for (let i = 0; i < nom.length; i++) h = (h * 31 + nom.charCodeAt(i)) % 360;
  return h;
}

/**
 * Avatar, avec repli sur les initiales.
 *
 * L'image peut manquer, et surtout elle peut ECHOUER — URL expiree, service
 * d'avatars hors ligne. On ecoute donc `onError` pour retomber sur les
 * initiales, au lieu de laisser le cadre casse du navigateur.
 *
 * L'`alt` est vide quand les initiales suivent : le nom serait annonce deux
 * fois. C'est le cas classique d'image decorative doublee d'un texte.
 */
export function Avatar({
  nom,
  src,
  taille = 40,
  className,
}: {
  nom: string;
  src?: string;
  taille?: number;
  className?: string;
}) {
  const [echec, setEchec] = useState(false);
  const h = teinte(nom);

  return (
    <span
      title={nom}
      className={cn('inline-grid shrink-0 place-items-center overflow-hidden rounded-full font-medium text-white', className)}
      style={{
        width: taille,
        height: taille,
        fontSize: Math.max(10, taille * 0.36),
        background: src && !echec ? undefined : `linear-gradient(135deg, hsl(${h} 60% 45%), hsl(${(h + 40) % 360} 60% 38%))`,
      }}
    >
      {src && !echec ? (
        <img src={src} alt="" onError={() => setEchec(true)} className="size-full object-cover" />
      ) : (
        <span aria-hidden>{initiales(nom)}</span>
      )}
      <span className="sr-only">{nom}</span>
    </span>
  );
}
