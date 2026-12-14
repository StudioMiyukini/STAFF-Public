#!/usr/bin/env bash
# @id     cmscore.deploy_pull
# @do     recuperer_site_et_dependances
# @role   exploitation
# @layer  outil
# @human  Socle CMS-CORE : récupère le site (dépôt privé) et ses dépendances en une commande (Linux, macOS).
# CMS-CORE — récupère le site (dépôt privé) + ses dépendances, en une commande.
#   Linux/macOS :  bash pull.sh [dossier-cible]
# Prérequis : git, node/npm, et un accès au dépôt privé (gh authentifié,
# ou un credential git / une clé SSH configurée).
set -euo pipefail

REPO="cms-core"
DIR="${1:-cms-core}"

echo "» CMS-CORE — récupération dans « $DIR »"
if [ -d "$DIR/.git" ]; then
  echo "» dépôt déjà présent → git pull --ff-only"
  git -C "$DIR" pull --ff-only
elif command -v gh >/dev/null 2>&1; then
  echo "» clone via gh (dépôt privé)…"
  gh repo clone "$REPO" "$DIR"
else
  echo "» clone via git…"
  git clone "https://github.com/$REPO.git" "$DIR"
fi

cd "$DIR"
echo "» installation des dépendances…"
if [ -f package-lock.json ]; then npm ci; else npm install; fi
echo "» build du front (dist/client)…"
npm run build

echo ""
echo "✓ CMS-CORE prêt dans $(pwd)"
echo "  Suite :"
echo "    1) base PostgreSQL — docker run -d --name core-db -e POSTGRES_PASSWORD=postgres \\"
echo "         -e POSTGRES_DB=cms_core -p 5468:5432 -v core-db-data:/var/lib/postgresql/data postgres:16-alpine"
echo "    2) config — copier .env.example en .env.local (DATABASE_URL, SESSION_SECRET, CMS_ADMIN_PASSWORD)"
echo "    3) démarrer — pm2 start ecosystem.config.cjs  (ou : NODE_ENV=production PORT=3468 npm start)"
