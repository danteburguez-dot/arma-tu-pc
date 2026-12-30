# Descarga la ultima version publicada en GitHub a tools\pendiente.
# tools\lanzar.ps1 la aplica al abrir la app la proxima vez.
$ErrorActionPreference = 'Stop'
try {
  $root = Split-Path $PSScriptRoot -Parent
  $feed = Invoke-WebRequest -Uri 'https://github.com/danteburguez-dot/arma-tu-pc/commits/main.atom' -UseBasicParsing -TimeoutSec 20
  $m = [regex]::Match($feed.Content, 'Commit/([0-9a-f]{40})')
  $sha = if ($m.Success) { $m.Groups[1].Value } else { '' }
  $verFile = Join-Path $root '.version'
  $local = if (Test-Path $verFile) { (Get-Content $verFile -Raw).Trim() } else { '' }
  if (-not $sha -or $sha -eq $local) { exit 0 }

  $files = @('tools/lanzar.ps1','tools/actualizar.ps1','tools/import-vinader.mjs','abrir-app.vbs','detener-servidor.bat','desinstalar.bat',
    'app.js','datos.js','datos.json','imagehash.js','index.html','logo-data.js','logo-icono.png','pdf.js',
    'server.mjs','styles.css','vinader-logo-brand.png','vinader.ico','package.json','package-lock.json',
    'ser-servidor.bat','ser-cliente.bat','logos/sudameris.png','logos/itau.png')
  # URL por commit (no por la rama main): GitHub cachea main unos minutos y podria bajar archivos viejos.
  $raw = "https://raw.githubusercontent.com/danteburguez-dot/arma-tu-pc/$sha/"
  $pend = Join-Path $root 'tools\pendiente'
  if (Test-Path $pend) { Remove-Item $pend -Recurse -Force }
  try {
    foreach ($f in $files) {
      $dest = Join-Path $pend ($f -replace '/', '\')
      New-Item -ItemType Directory -Path (Split-Path $dest -Parent) -Force | Out-Null
      Invoke-WebRequest -Uri ($raw + $f) -OutFile $dest -UseBasicParsing -TimeoutSec 60
      if ((Get-Item $dest).Length -eq 0) { throw "archivo vacio: $f" }
    }
  } catch {
    if (Test-Path $pend) { Remove-Item $pend -Recurse -Force }
    throw
  }
  Set-Content -Path $verFile -Value $sha -Encoding ASCII
  Write-Output 'Actualizacion descargada: se aplica al abrir la app.'
} catch {
  Write-Output ('Sin actualizacion: ' + $_.Exception.Message)
}
exit 0
