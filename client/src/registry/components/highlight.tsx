/*
 * @id     cmscore.registry_components_highlight
 * @do     highlight
 * @role   donnee
 * @layer  ui
 * @human  client — module « highlight ».
 */
import { Fragment, useMemo } from 'react';
import { cn } from '@/lib/cn';

/**
 * Surlignage de correspondance.
 *
 * Ce qui met en évidence les mots cherchés dans une liste de résultats. Trois
 * raisons de ne pas l'écrire à la main.
 *
 * **Jamais de HTML injecté.** La solution paresseuse est un `replace` suivi d'un
 * `dangerouslySetInnerHTML` : c'est une faille dès que le texte vient d'ailleurs.
 * Ici le texte est découpé en fragments React, il ne peut rien s'y exécuter.
 *
 * **La recherche ignore les accents, l'affichage les garde.** On cherche sur une
 * copie normalisée mais on découpe le texte **original** aux mêmes positions —
 * taper « eclair » surligne « éclair » sans l'abîmer. Cela n'est possible que
 * parce que la normalisation NFD suivie du retrait des diacritiques conserve les
 * indices ; c'est vrai pour le français, et le composant le dit.
 *
 * **`<mark>` plutôt qu'un `<span>` coloré.** L'élément porte le sens « pertinent
 * ici », et les lecteurs d'écran peuvent l'annoncer.
 */

const sansAccents = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '');

export function Highlight({
  texte,
  requete,
  /** Surligne chaque mot séparément plutôt que la phrase entière. */
  parMot = true,
  className,
  classeMarque,
}: {
  texte: string;
  requete: string;
  parMot?: boolean;
  className?: string;
  classeMarque?: string;
}) {
  const morceaux = useMemo(() => {
    const q = requete.trim();
    if (!q) return [{ t: texte, marque: false }];

    // NFD + retrait des diacritiques conserve les indices pour le francais :
    // on peut donc chercher sur la copie et decouper l'original.
    const plat = sansAccents(texte).toLowerCase();
    const termes = (parMot ? q.split(/\s+/) : [q])
      .map((t) => sansAccents(t).toLowerCase())
      .filter(Boolean);
    if (termes.length === 0) return [{ t: texte, marque: false }];

    const zones: [number, number][] = [];
    for (const t of termes) {
      let d = plat.indexOf(t);
      while (d !== -1) {
        zones.push([d, d + t.length]);
        d = plat.indexOf(t, d + t.length);
      }
    }
    if (zones.length === 0) return [{ t: texte, marque: false }];

    // Fusion des chevauchements, sinon deux termes voisins produisent des
    // marques imbriquees.
    zones.sort((a, b) => a[0] - b[0]);
    const fusion: [number, number][] = [zones[0]!];
    for (const [d, f] of zones.slice(1)) {
      const dernier = fusion[fusion.length - 1]!;
      if (d <= dernier[1]) dernier[1] = Math.max(dernier[1], f);
      else fusion.push([d, f]);
    }

    const sortie: { t: string; marque: boolean }[] = [];
    let pos = 0;
    for (const [d, f] of fusion) {
      if (d > pos) sortie.push({ t: texte.slice(pos, d), marque: false });
      sortie.push({ t: texte.slice(d, f), marque: true });
      pos = f;
    }
    if (pos < texte.length) sortie.push({ t: texte.slice(pos), marque: false });
    return sortie;
  }, [texte, requete, parMot]);

  return (
    <span className={className}>
      {morceaux.map((m, i) =>
        m.marque ? (
          <mark
            key={i}
            className={cn('rounded-[3px] bg-violet-400/30 px-0.5 text-inherit', classeMarque)}
          >
            {m.t}
          </mark>
        ) : (
          <Fragment key={i}>{m.t}</Fragment>
        ),
      )}
    </span>
  );
}
