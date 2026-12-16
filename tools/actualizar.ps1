# Actualiza la app instalada en esta PC con la ultima version publicada en GitHub.
# Se ejecuta al abrir iniciar-servidor.bat. Si no hay internet, sigue con la version local.
$ErrorActionPreference = 'Stop'
try {
  $root = Split-Path $PSScriptRoot -Parent
  # Se lee el feed de commits (la API publica a veces responde 403 por limite).
  $feed = Invoke-WebRequest -Uri 'https://github.com/danteburguez-dot/arma-tu-pc/commits/main.atom' -UseBasicParsing -TimeoutSec 20
  $m = [regex]::Match($feed.Content, 'Commit/([0-9a-f]{40})')
  $sha = if ($m.Success) { $m.Groups[1].Value } else { '' }
  $verFile = Join-Path $root '.version'
  $local = if (Test-Path $verFile) { (Get-Content $verFile -Raw).Trim() } else { '' }
  if (-not $sha -or $sha -eq $local) { exit 0 }

  # No se actualizan los .bat ni este script mientras se estan ejecutando.
  $files = @('index.html','app.js','styles.css','pdf.js','server.mjs','datos.json','datos.js',
    'imagehash.js','logo-data.js','logo-icono.png','vinader-logo-brand.png','vinader.ico',
    'package.json','package-lock.json','logos/sudameris.png','logos/itau.png')
  $raw = 'https://raw.githubusercontent.com/danteburguez-dot/arma-tu-pc/main/'
  $tmp = Join-Path $env:TEMP ('vinader-upd-' + [guid]::NewGuid().ToString('N'))
  New-Item -ItemType Directory -Path $tmp -Force | Out-Null
  try {
    foreach ($f in $files) {
      $dest = Join-Path $tmp $f
      New-Item -ItemType Directory -Path (Split-Path $dest -Parent) -Force | Out-Null
      Invoke-WebRequest -Uri ($raw + $f) -OutFile $dest -UseBasicParsing -TimeoutSec 60
      if ((Get-Item $dest).Length -eq 0) { throw "archivo vacio: $f" }
    }
    foreach ($f in $files) {
      $target = Join-Path $root $f
      New-Item -ItemType Directory -Path (Split-Path $target -Parent) -Force | Out-Null
      Move-Item (Join-Path $tmp $f) $target -Force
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
