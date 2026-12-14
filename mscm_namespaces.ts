// Registre d'espaces de noms MSCM de Staff — déclare les nœuds parents des identifiants
// hiérarchiques (staff.*, ui.*). Fichier de documentation uniquement : rien ne l'importe.
// Index : `npm run mscm` (régénère mscm_index/ et mscm_index/STAFF.md), `npm run mscm:check` (vérifie).

/*
 * @id     staff
 * @do     orchestrer_sessions_agents
 * @role   orchestration
 * @layer  domaine
 * @human  Staff : orchestrateur maison de sessions d'agents (Claude Code, Codex) — hub (server/staff), relais, CLI eq, interface ; appli dérivée du socle CMS-CORE (racine cmscore).
 */

/*
 * @id     staff.shared
 * @do     partager_regles_client_serveur
 * @role   donnee
 * @layer  partage
 * @human  Staff : règles pures communes au client et au serveur (saisie, confinement des chemins, noms de variables, arbre des sessions).
 */

/*
 * @id     staff.roles
 * @do     gerer_roles_de_session
 * @role   orchestration
 * @layer  domaine
 * @human  Staff : rôles (profils de session) — schéma, lancement, stockage versionné, catalogue, API de l'atelier.
 */

/*
 * @id     staff.scripts
 * @do     outiller_exploitation
 * @role   exploitation
 * @layer  outil
 * @human  Staff : scripts d'exploitation (équipe entière, API locale, captures, recette, index MSCM).
 */

/*
 * @id     staff.outils
 * @do     outiller_les_agents
 * @role   outil
 * @layer  outil
 * @human  Staff : outils maison mis à disposition des agents (client sns-hub, génération d'images).
 */

/*
 * @id     staff.hebergement
 * @do     servir_fichiers_des_equipes
 * @role   hebergement
 * @layer  infra
 * @human  Staff : petits serveurs autour du hub (aperçu des fichiers montrés sur Tailscale, jeu statique Démo).
 */

/*
 * @id     staff.maquettes
 * @do     regrouper_maquettes
 * @role   doc
 * @layer  doc
 * @human  Staff : maquettes d'interface et leurs outils de capture (docs/maquettes).
 */

/*
 * @id     staff.maquettes.legende
 * @do     maquetter_kit_legende
 * @role   doc
 * @layer  doc
 * @human  Staff : maquette du kit « Légende » (29/11) et script de capture associé.
 */

/*
 * @id     ui
 * @do     regrouper_composants_kit
 * @role   ui
 * @layer  presentation
 * @human  Composants d'interface du kit (client/src/components/ui) : chanfrein, kit Légende, jauges, ornements.
 */

/*
 * @id     ui.ornaments
 * @do     regrouper_ornements
 * @role   ui
 * @layer  presentation
 * @human  Ornements décoratifs du kit (rose des vents, dé, filet).
 */
