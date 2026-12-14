# CMS-CORE — récupère le site (dépôt privé) + ses dépendances, en une commande.
#   Windows :  powershell -ExecutionPolicy Bypass -File pull.ps1 [dossier-cible]
# Prérequis : git, node/npm, et un accès au dépôt privé (gh authentifié,
# ou un credential git / une clé SSH configurée).
$ErrorActionPreference = 'Stop'

$Repo = 'cms-core'
$Dir  = if ($args.Count -ge 1) { $args[0] } else { 'cms-core' }

Write-Host "» CMS-CORE — récupération dans « $Dir »"
if (Test-Path (Join-Path $Dir '.git')) {
  Write-Host "» dépôt déjà présent → git pull --ff-only"
  git -C $Dir pull --ff-only
} elseif (Get-Command gh -ErrorAction SilentlyContinue) {
  Write-Host "» clone via gh (dépôt privé)…"
  gh repo clone $Repo $Dir
} else {
  Write-Host "» clone via git…"
  git clone "https://github.com/$Repo.git" $Dir
}

Set-Location $Dir
Write-Host "» installation des dépendances…"
if (Test-Path 'package-lock.json') { npm ci } else { npm install }
Write-Host "» build du front (dist/client)…"
npm run build

Write-Host ""
Write-Host "✓ CMS-CORE prêt dans $(Get-Location)"
Write-Host "  Suite :"
Write-Host "    1) base PostgreSQL (docker) :"
Write-Host "       docker run -d --name core-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=cms_core ``"
Write-Host "         -p 5468:5432 -v core-db-data:/var/lib/postgresql/data postgres:16-alpine"
Write-Host "    2) config : copier .env.example en .env.local (DATABASE_URL, SESSION_SECRET, CMS_ADMIN_PASSWORD)"
Write-Host "    3) démarrer : pm2 start ecosystem.config.cjs"
