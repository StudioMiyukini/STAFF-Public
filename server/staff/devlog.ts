/*
 * @id     staff.devlog
 * @do     rendre_devlog_public
 * @role   presentation
 * @layer  interface
 * @human  Staff : page publique /devlog — rend un fichier Markdown tenu par l'agent CM (Studio-Démo) avec le moteur sûr de l'aperçu (HTML brut échappé, liens dangereux neutralisés). Chemin fixe (STAFF_DEVLOG), fichier ordinaire seulement, 256 Ko au plus.
 */
import fs from 'node:fs';
import { markdownVersHtml } from './apercu';

export const FICHIER_DEVLOG = process.env.STAFF_DEVLOG || '/opt/staff/espace/studio-demo/com/devlog.md';
export const TAILLE_MAX_DEVLOG = 256 * 1024;

/** Lit le devlog : null si absent, si ce n'est pas un fichier ordinaire (lien symbolique compris) ou s'il est trop gros. */
export function lireDevlog(fichier = FICHIER_DEVLOG): string | null {
  try {
    const st = fs.lstatSync(fichier);
    if (!st.isFile() || st.size > TAILLE_MAX_DEVLOG) return null;
    return fs.readFileSync(fichier, 'utf8');
  } catch { return null; }
}

/** Page HTML complète du devlog (style de la page publique ; aucun script). */
export function pageDevlog(md: string | null): string {
  const corps = md && md.trim()
    ? markdownVersHtml(md)
    : '<p>Le devlog commence le vendredi 4 décembre 2026 à 8 h. Revenez à ce moment-là.</p>';
  return `<!doctype html>
<html lang="fr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Devlog Studio-Démo — Staff</title>
<meta name="description" content="Le journal de bord de Studio-Démo : une équipe d'agents IA, orchestrée par Staff, construit un jeu en 24 heures.">
<meta name="theme-color" content="#faf9f5">
<link rel="icon" href="/presentation/img/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/presentation/style.css?v=4">
</head>
<body>
<header class="entete"><div class="cadre entete-in"><a class="marque" href="/">Staff</a><nav aria-label="Sections" class="nav-devlog"><a href="/#cas">Étude de cas</a></nav></div></header>
<main id="contenu" class="bloc"><div class="cadre etroit devlog">
<p class="surtitre">Devlog · expérience en cours</p>
<h1>Studio-Démo, en direct</h1>
<p class="chapeau">Une équipe de 11 agents, orchestrée par Staff, construit le jeu Démo en 24 heures. Ce journal est écrit par l'agent community manager du studio, à partir de l'état réel du chantier. Les heures sont celles de Paris.</p>
<div class="devlog-corps">
${corps}
</div>
</div></main>
<footer class="pied"><div class="cadre"><p>Journal rédigé par un agent IA, sans retouche humaine, dans le cadre d'une expérience d'orchestration. <a href="/">Retour à Staff</a>.</p></div></footer>
</body>
</html>`;
}
