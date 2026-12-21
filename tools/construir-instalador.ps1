# Arma "Presupuesto Vinader Setup.exe" (instalador) y "Presupuesto Vinader - App.zip".
# Uso: powershell -ExecutionPolicy Bypass -File tools\construir-instalador.ps1
$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$salida = Join-Path $env:USERPROFILE 'Downloads'
$stage = Join-Path $env:TEMP 'pv-build'
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Path $stage | Out-Null

$archivos = @('abrir-app.vbs','iniciar-servidor.bat','detener-servidor.bat','desinstalar.bat','instalar.bat',
  'app.js','datos.js','datos.json','imagehash.js','index.html','logo-data.js','logo-icono.png','pdf.js',
  'server.mjs','styles.css','vinader-logo-brand.png','vinader.ico','package.json','package-lock.json',
  'tools/actualizar.ps1','tools/lanzar.ps1','tools/import-vinader.mjs','logos/sudameris.png','logos/itau.png')
foreach ($f in $archivos) {
  $dst = Join-Path $stage $f
  New-Item -ItemType Directory -Path (Split-Path $dst -Parent) -Force | Out-Null
  Copy-Item (Join-Path $repo $f) $dst -Force
}
Copy-Item (Join-Path $repo 'node_modules') (Join-Path $stage 'node_modules') -Recurse -Force
Copy-Item (Join-Path $repo '.env.local') (Join-Path $stage 'env.local') -Force

Add-Type -AssemblyName System.IO.Compression
$zipTmp = Join-Path $env:TEMP 'pv-build.zip'
if (Test-Path $zipTmp) { Remove-Item $zipTmp -Force }
$fs = [IO.File]::Open($zipTmp, 'Create')
$za = New-Object IO.Compression.ZipArchive($fs, [IO.Compression.ZipArchiveMode]::Create)
Get-ChildItem $stage -Recurse -File | ForEach-Object {
  $rel = $_.FullName.Substring($stage.Length + 1).Replace('\', '/')
  $e = $za.CreateEntry($rel, [IO.Compression.CompressionLevel]::Optimal)
  $es = $e.Open(); $src = [IO.File]::OpenRead($_.FullName); $src.CopyTo($es); $src.Dispose(); $es.Dispose()
}
$za.Dispose(); $fs.Dispose()

$stub = [IO.File]::ReadAllBytes((Join-Path $repo 'tools\instalador-base.exe'))
$zip = [IO.File]::ReadAllBytes($zipTmp)
# El instalador espera al final 8 bytes con el tamano del zip (Int64 little-endian).
$trailer = [BitConverter]::GetBytes([long]$zip.Length)
$out = New-Object byte[] ($stub.Length + $zip.Length + $trailer.Length)
[Array]::Copy($stub, 0, $out, 0, $stub.Length)
[Array]::Copy($zip, 0, $out, $stub.Length, $zip.Length)
[Array]::Copy($trailer, 0, $out, $stub.Length + $zip.Length, $trailer.Length)
[IO.File]::WriteAllBytes((Join-Path $salida 'Presupuesto Vinader Setup.exe'), $out)
Copy-Item $zipTmp (Join-Path $salida 'Presupuesto Vinader - App.zip') -Force
Write-Output ("Listo: instalador " + [math]::Round($out.Length / 1MB, 1) + " MB, archivos " + (Get-ChildItem $stage -Recurse -File).Count)
