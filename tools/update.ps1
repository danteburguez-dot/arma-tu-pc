# Actualización automática: re-scrapea las 4 fuentes, regenera datos/huellas y publica en GitHub Pages si hubo cambios.
# Uso: powershell -ExecutionPolicy Bypass -File tools\update.ps1
$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

node tools/scrape.mjs
if ($LASTEXITCODE -ne 0) { throw 'scrape falló' }

node tools/check.mjs
if ($LASTEXITCODE -ne 0) { throw 'dataset incompleto: no se publica' }

node tools/imagehash.mjs
if ($LASTEXITCODE -ne 0) { throw 'imagehash falló' }

git add datos.json datos.js imagehash.js tools/scrape-report.json
git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
  git commit -m ("Actualización automática de precios " + (Get-Date -Format 'yyyy-MM-dd'))
  git push origin main
  Write-Output 'Publicado.'
} else {
  Write-Output 'Sin cambios.'
}
