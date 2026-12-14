/*
 * @id     cmscore.registry_components_use_styles
 * @do     use_styles
 * @role   donnee
 * @layer  ui
 * @human  client — module « use-styles ».
 */
import { useInsertionEffect } from 'react';

/**
 * Pose une feuille de style une seule fois, quelle que soit la version de React.
 *
 * ---------------------------------------------------------------------------
 * Pourquoi ce crochet existe
 * ---------------------------------------------------------------------------
 * React 19 sait dédupliquer et remonter dans le `<head>` un `<style href
 * precedence>` écrit en plein JSX. C'est élégant — et ça n'existe pas avant.
 *
 * Sur React 18, le même code produit `<style href="…" precedence="…">` **là où
 * il est écrit** : attribut invalide sur un `<style>`, aucune déduplication, et
 * autant d'exemplaires de la feuille que d'instances du composant. Le tout sans
 * la moindre erreur — la page a l'air correcte, elle traîne juste vingt copies
 * du même CSS. Et la vérification de types échoue, ce qui est la seule bonne
 * nouvelle de l'affaire : le défaut se voit à la compilation.
 *
 * Ce crochet fait le même travail sur les deux versions.
 *
 * ---------------------------------------------------------------------------
 * Pourquoi `useInsertionEffect`
 * ---------------------------------------------------------------------------
 * C'est le seul moment du cycle où React autorise l'insertion d'une feuille de
 * style : il s'exécute **avant** les effets de mise en page, donc avant qu'un
 * composant ne mesure quoi que ce soit. Poser le style dans un `useEffect`
 * ordinaire ferait mesurer les tailles d'avant l'application du CSS, et poser
 * pendant le rendu est interdit — React peut rendre deux fois, ou abandonner.
 *
 * La marque est portée par un identifiant sur l'élément : deux instances, deux
 * appels, une seule feuille. Le compteur en mémoire ne suffirait pas — un
 * rechargement à chaud recharge le module et le remettrait à zéro.
 *
 * ---------------------------------------------------------------------------
 * Ce que ce crochet ne fait pas
 * ---------------------------------------------------------------------------
 * Il n'écrit rien lors d'un rendu côté serveur : les effets n'y tournent pas.
 * Le HTML initial arrive donc sans ces styles, appliqués dès l'hydratation.
 * C'est sans conséquence ici — tous les composants concernés sont visuels et
 * interactifs, jamais du contenu à indexer. Si vous en avez besoin au premier
 * rendu, sortez la feuille dans votre CSS global.
 */
export function useStyles(id: string, css: string): void {
  useInsertionEffect(() => {
    if (typeof document === 'undefined') return;
    if (document.getElementById(id)) return;
    const n = document.createElement('style');
    n.id = id;
    n.textContent = css;
    document.head.appendChild(n);
    // Pas de retrait au démontage : la feuille est partagée par toutes les
    // instances, et la retirer casserait celles qui restent.
  }, [id, css]);
}

/**
 * Le contrat de jetons du registre.
 *
 * Les composants sont écrits pour un fond sombre — c'est le décor du site du
 * registre — mais ils ne codent plus leurs couleurs en dur : chaque teinte
 * passe par une variable CSS **avec sa valeur sombre en repli**. Un projet à
 * fond clair n'a donc que six déclarations à écrire, une fois, dans son CSS
 * global :
 *
 *   :root {
 *     --st-ink:            #16181f;                  // texte principal
 *     --st-ink-doux:       rgba(22,24,31,.68);       // texte secondaire
 *     --st-ink-faible:     rgba(22,24,31,.45);       // texte tertiaire
 *     --st-filet:          rgba(22,24,31,.14);       // bordures, séparateurs
 *     --st-voile:          rgba(22,24,31,.045);      // aplats discrets
 *     --st-fond:           #ffffff;                  // fond des cartes pleines
 *     --st-inverse-fond:   #16181f;                  // bouton inversé
 *     --st-inverse-encre:  #ffffff;
 *   }
 *
 * Sans ces déclarations, rien ne change : les replis sont exactement les
 * valeurs d'origine. C'est la condition pour qu'un contrat de jetons soit
 * adoptable — il ne doit rien casser chez ceux qui l'ignorent.
 */
export const JETONS_HUMAIN = [
  '--st-ink', '--st-ink-doux', '--st-ink-faible',
  '--st-filet', '--st-voile', '--st-fond',
  '--st-inverse-fond', '--st-inverse-encre',
] as const;
