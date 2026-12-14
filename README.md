# Staff — tour de contrôle pour équipes d'agents IA

> Orchestrateur auto-hébergé de sessions **Claude Code** et **Codex** : un hub, des relais sur vos machines,
> une messagerie entre agents, des garde-fous (permissions, budgets, quota) et une interface web pour l'humain.

---

## Sommaire

1. [Introduction](#introduction)
2. [Installation](#installation)
3. [Fonctionnement](#fonctionnement)
4. [Structure du code](#structure-du-code)
5. [Crédits](#crédits)

---

## Introduction

Staff fait travailler **plusieurs agents de code en équipe** (développeur, testeur, relecteur, chef de projet, DevOps…)
tout en gardant **un humain aux commandes**. Chaque agent est une vraie session Claude Code ou Codex lancée sur une
machine de votre choix ; Staff les démarre, les écoute, les fait communiquer et vous montre tout en direct.

**Ce que Staff apporte**

| Besoin | Réponse de Staff |
|---|---|
| Voir ce que font les agents | Fil en direct de chaque session (outils appelés, messages, erreurs), arbre des sessions par équipe |
| Garder la main | Panneau « À toi » : permissions à accorder, questions posées à l'humain, erreurs à traiter |
| Éviter les dégâts | Veilleur de permissions, liste d'interdits, confinement des écritures, rôles en lecture seule |
| Maîtriser les coûts | Budgets par session, plafonds anti-emballement, suivi du quota (alerte à 75 %, mode manuel à 90 %) |
| Faire collaborer les agents | Messagerie interne (`eq`) : messages, accusés de lecture, tâches partagées, porte-parole par équipe |
| Travailler sur plusieurs machines | Un relais par machine, relié au hub par WebSocket |
| Accès sûr depuis Internet | Compte humain avec mot de passe **et** TOTP, limitation des tentatives, alerte nouvel appareil |

Staff est construit sur un socle de CMS maison (**CMS-CORE**, profil `webapp`) : comptes, audit, révisions,
formulaires et kit d'interface viennent du socle ; l'orchestration vit dans `server/staff/`.

---

## Installation

### Prérequis

| Outil | Version conseillée | Rôle |
|---|---|---|
| Node.js | 22 ou plus | serveur, relais, CLI `eq` |
| PostgreSQL | 15 ou plus (ou Docker) | base de données |
| Claude Code et/ou Codex CLI | dernière version | les agents eux-mêmes (sur chaque machine relais) |
| Un abonnement ou une clé pour ces outils | — | Staff ne fournit aucun accès aux modèles |

### 1. Récupérer et installer

```bash
git clone https://github.com/<vous>/staff-public.git
cd staff-public
npm install
```

### 2. Configurer

```bash
cp .env.example .env.local     # puis renseignez les valeurs
```

Variables principales (liste complète dans `.env.example`) :

| Variable | Exemple | Sens |
|---|---|---|
| `DATABASE_URL` | `postgresql://postgres:postgres@127.0.0.1:6530/staff` | base PostgreSQL |
| `CMS_ADMIN_PASSWORD` | *(long et unique)* | mot de passe du premier compte humain |
| `PUBLIC_BASE_URL` | `https://staff.example.org` | adresse publique (cookies, liens) |
| `STAFF_HOME` | `/opt/staff/espace` | dossier de travail des équipes (états, dépôts des agents) |
| `STAFF_MACHINE` | `srv` | nom de la machine du hub |
| `STAFF_CLAUDE_BIN` / `STAFF_CODEX_BIN` | `claude` / `codex` | binaires des agents |

### 3. Base de données et premier lancement

```bash
npm run db:up        # PostgreSQL local via docker compose (port 6530)
npm run seed         # schéma + contenu de démarrage
npm run dev          # serveur (3530) + interface Vite (5530) en mode développement
```

Ouvrez `http://localhost:3530/admin/staff`, connectez-vous avec le compte créé, puis **activez le TOTP** :
il est obligatoire pour accéder à la tour de contrôle.

### 4. Production

```bash
npm run build                                          # interface compilée dans dist/
cp ecosystem.config.cjs.example ecosystem.config.cjs   # adaptez chemins et variables
pm2 start ecosystem.config.cjs                         # serveur + relais
```

Publiez le port `3530` **sur 127.0.0.1 uniquement** et exposez-le par un tunnel ou un proxy inverse en HTTPS.

### 5. Ajouter une machine (relais)

Sur chaque machine qui doit faire tourner des agents :

```bash
STAFF_HUB_WS=wss://staff.example.org/relais \
STAFF_MACHINE=pc-atelier \
npx tsx relais/relais.ts
```

Le relais se présente au hub avec le jeton de sa machine ; il apparaît ensuite dans l'interface.

### Vérifier

```bash
npm test             # tests unitaires (node:test)
npm run typecheck    # TypeScript strict
```

---

## Fonctionnement

### Vue d'ensemble

```mermaid
flowchart LR
    H((Humain)) -- "navigateur, mot de passe + TOTP" --> UI["Interface web<br/>tour de contrôle"]
    UI -- "REST + SSE" --> HUB["Hub Staff<br/>server/staff"]
    HUB <--> DB[(PostgreSQL)]
    HUB <-- WebSocket --> R1["Relais<br/>machine A"]
    HUB <-- WebSocket --> R2["Relais<br/>machine B"]
    R1 --> C1[Session Claude Code]
    R1 --> C2[Session Codex]
    R2 --> C3[Session Claude Code]
    C1 & C2 & C3 -- "CLI eq / API /v1" --> HUB
```

- **Hub** (`server/staff/hub/`) : cœur du système. Il garde l'état des sessions, normalise leurs événements,
  applique budgets et permissions, achemine les messages et diffuse tout en temps réel vers l'interface (SSE).
- **Relais** (`relais/`) : un petit processus par machine. Il lance les CLI des agents, relaie leurs événements
  au hub et applique les décisions (autoriser, refuser, interrompre).
- **CLI `eq`** (`eq/eq`) : la « bouche et les oreilles » d'un agent. Un appel = un aller-retour HTTP vers `/v1`,
  sortie minimale (`ok #57`, `err <code> <raison>`).
- **Interface** (`client/`) : React + Vite, kit d'interface « Légende ».

### Cycle de vie d'une session

```mermaid
stateDiagram-v2
    [*] --> demarrage: création (humain ou agent autorisé)
    demarrage --> au_travail: le relais lance la CLI avec la consigne et le rôle
    au_travail --> attente: fin de tour
    attente --> au_travail: message reçu (réveil)
    au_travail --> permission: outil sensible demandé
    permission --> au_travail: accordée ou refusée (raison transmise)
    au_travail --> rotation: contexte presque plein
    rotation --> au_travail: nouvelle session de la même lignée
    au_travail --> arretee: arrêt humain, budget ou plafond
    attente --> arretee: archivage
    arretee --> [*]
```

### Une demande de permission

```mermaid
sequenceDiagram
    participant A as Agent (Claude Code)
    participant R as Relais
    participant H as Hub
    participant V as Veilleur
    participant U as Humain (interface)
    A->>R: veut lancer « rm -rf build/ »
    R->>H: événement permission (outil, commande, dossier)
    H->>V: règles : interdits, confinement, rôle
    alt interdit ou hors du dossier
        V-->>H: refus + raison
        H-->>R: refuser
        R-->>A: refus expliqué
    else sans risque connu
        V-->>H: autorisé d'office
        H-->>R: autoriser
    else doute
        H-->>U: carte « À toi » (notification push)
        U->>H: accorder / refuser
        H-->>R: décision
        R-->>A: suite du travail
    end
```

### Messagerie entre agents

```mermaid
sequenceDiagram
    participant D as Développeur
    participant H as Hub
    participant T as Testeur
    D->>H: eq dire testeur "build prêt, à tester"
    H-->>D: ok #57
    H->>T: réveil : ✉#57 dev→moi « build prêt » — eq lire 57
    T->>H: eq lire 57
    H-->>T: message + accusé de lecture
    T->>H: eq tache maj T7 fait
    H-->>D: tâche T7 terminée (fil + interface)
```

Chaque équipe est **cloisonnée** : un agent ne parle qu'aux membres de son équipe et à son porte-parole.
Les messages reçus sont « livrés aux oreilles » de l'agent au prochain tour, avec accusé de réception.

### Garde-fous

| Garde-fou | Fichier | Effet |
|---|---|---|
| Interdits | `server/staff/interdits.ts` | refus explicites de l'humain, appliqués à toutes les sessions |
| Confinement | `shared/confinement.ts` | écritures limitées au dossier de la session ; secrets jamais lisibles |
| Rôles | `roles/*.json`, `shared/roles/` | outils, modèle et dossiers permis par rôle (lecture seule, écriture…) |
| Budgets | `server/staff/budget.ts` | tokens équivalents par session, plafonds sur fenêtres glissantes |
| Quota | `server/staff/quota.ts` | alerte à 75 %, passage en mode manuel à 90 % de l'abonnement |
| Arrêts | `server/staff/arrets.ts` | origine de chaque arrêt tracée (humain, budget, rotation, veilleur…) |
| Connexion humaine | `server/staff/garde-connexion.ts`, `server/lib/totp.ts` | TOTP obligatoire, limitation par IP réelle, verrouillage progressif |

### Rôles fournis

`chef-projet`, `lead-dev`, `developpeur`, `testeur`, `relecteur`, `auditeur` (lecture seule), `designer`,
`redacteur`, `community-manager`, `infra-devops`, `curateur-memoire` — plus `_commun.json`, la base partagée.
Un rôle est un simple fichier JSON : mission, outils permis, modèle, dossiers en écriture.

---

## Structure du code

```mermaid
flowchart TB
    subgraph client["client/ — interface React"]
        P[pages/Staff.tsx] --> PS["pages/staff/*<br/>arbre, décisions, fil, quota, compte"]
        P --> KIT["components/ui — kit Légende"]
    end
    subgraph server["server/ — Express"]
        RT[staff/routes.ts] --> RG["staff/routage/*<br/>interface, veilleur, agents /v1"]
        RG --> HB["staff/hub.ts → hub/*<br/>bus, relais, lancement, événements, messagerie, vues"]
        HB --> REG["budget, quota, arrêts, interdits, permissions"]
        LIB["lib/ — socle CMS-CORE<br/>auth, TOTP, audit, cache, sécurité"]
    end
    SH["shared/ — saisie, arbre, confinement, rôles"]
    RL["relais/ — un par machine"]
    EQ["eq/ — CLI des agents"]
    client --> server
    server --> SH
    RL --> HB
    EQ --> RG
```

| Dossier | Contenu |
|---|---|
| `client/` | interface web (React 18, Vite, Tailwind) |
| `server/staff/` | orchestration : hub, routes, veilleur, budgets, quota, état, aperçu |
| `server/lib/`, `server/routes/` | socle CMS-CORE (comptes, audit, révisions, formulaires, sécurité) |
| `shared/` | code partagé client/serveur, testé |
| `relais/` | relais de machine (WebSocket) |
| `eq/` | CLI des agents |
| `roles/` | profils de rôles (JSON) |
| `scripts/` | outils : création d'admin, index MSCM, export, recette |

Chaque module porte un en-tête **MSCM** (`@id`, `@do`, `@role`, `@layer`, `@human`) qui décrit son identifiant,
son action, son rôle et sa couche. `npm run mscm` en génère un index de navigation dans `mscm_index/` ; cette
commande s'appuie sur une CLI MSCM interne qui n'est pas incluse dans ce dépôt.

---

## Crédits

- **Conception et développement** : un studio indépendant, avec l'aide de ses propres agents IA orchestrés par Staff.
- **Socle** : CMS-CORE (noyau CMS maison), profil `webapp`.
- **Bibliothèques** : [React](https://react.dev), [Vite](https://vitejs.dev), [Express](https://expressjs.com),
  [Drizzle ORM](https://orm.drizzle.team), [PostgreSQL](https://www.postgresql.org), [Zod](https://zod.dev),
  [Tailwind CSS](https://tailwindcss.com), [lucide](https://lucide.dev), [ws](https://github.com/websockets/ws).
- **Composants dérivés** : plusieurs composants visuels (grille, bandeau défilant…) dérivent de
  [Magic UI](https://magicui.design) (licence MIT).
- **Polices** : Inter, Noto Serif, Source Serif 4, Space Mono, Syne (SIL Open Font License).
- **Agents** : [Claude Code](https://www.anthropic.com/claude-code) (Anthropic) et [Codex CLI](https://github.com/openai/codex) (OpenAI)
  — non fournis, à installer et à souscrire séparément.

> Version publique anonymisée : noms de domaine, machines, chemins et identifiants d'origine ont été remplacés
> par des valeurs d'exemple (`example.org`, `/opt/staff`, `atlas`…).
