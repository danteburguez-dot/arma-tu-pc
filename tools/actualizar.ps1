# Actualiza la app instalada en esta PC con la ultima version publicada en GitHub.
# Se ejecuta al abrir iniciar-servidor.bat. Si no hay internet, sigue con la version local.
$ErrorActionPreference = 'Stop'
try {
  $root = Split-Path $PSScriptRoot -Parent
  $api = 'https://api.github.com/repos/danteburguez-dot/arma-tu-pc/commits/main'
  $sha = (Invoke-RestMethod -Uri $api -Headers @{ 'User-Agent' = 'VinaderApp' } -TimeoutSec 20).sha
  $verFile = Join-Path $root '.version'
  $local = if (Test-Path $verFile) { (Get-Content $verFile -Raw).Trim() } else { '' }
  if (-not $sha -or $sha -eq $local) { exit 0 }

  # No se actualizan los .bat ni este script mientras se estan ejecutando.
  $files = @('index.html','app.js','styles.css','pdf.js','server.mjs','datos.json','datos.js',
    'imagehash.js','logo-data.js','logo-icono.png','vinader-logo-brand.png','vinader.ico',
    'package.json','package-lock.json')
  $raw = 'https://raw.githubusercontent.com/danteburguez-dot/arma-tu-pc/main/'
  $tmp = Join-Path $env:TEMP ('vinader-upd-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp -Force | Out-Null
  try {
    foreach ($f in $files) {
      $dest = Join-Path $tmp $f
      Invoke-WebRequest -Uri ($raw + $f) -OutFile $dest -UseBasicParsing -TimeoutSec 60
      if ((Get-Item $dest).Length -eq 0) { throw "archivo vacio: $f" }
    }
    foreach ($f in $files) {
      Move-Item (Join-Path $tmp $f) (Join-Path $root $f) -Force
    }
    Set-Content -Path $verFile -Value $sha -Encoding ASCII
    Write-Output 'App actualizada a la ultima version.'
  } finally {
    Remove-Item $tmp -Recurse -Force -ErrorAction SilentlyContinue
  }
} catch {
  Write-Output ('Sin actualizacion: ' + $_.Exception.Message)
}
exit 0
