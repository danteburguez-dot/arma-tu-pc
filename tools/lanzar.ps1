# Arranque de Presupuesto Vinader: aplica actualizaciones pendientes, levanta el servidor y abre la ventana.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
$pend = Join-Path $root 'tools\pendiente'
$url = 'http://localhost:3000/?app=1#/presupuesto'

function Escucha {
  & curl.exe -s -o nul --max-time 2 http://127.0.0.1:3000/
  return ($LASTEXITCODE -eq 0)
}

$aplicadas = $false
if (Test-Path $pend) {
  Get-ChildItem $pend -Recurse -File | ForEach-Object {
    $dst = Join-Path $root $_.FullName.Substring($pend.Length + 1)
    New-Item -ItemType Directory -Path (Split-Path $dst -Parent) -Force | Out-Null
    Copy-Item $_.FullName $dst -Force
    $aplicadas = $true
  }
  Remove-Item $pend -Recurse -Force
}

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  Start-Process 'https://nodejs.org/es'
  Add-Type -AssemblyName PresentationFramework
  [System.Windows.MessageBox]::Show('Falta Node.js. Se abrio la pagina para instalarlo.', 'Presupuesto Vinader') | Out-Null
  exit 1
}

$envFile = Join-Path $root '.env.local'
if (-not (Test-Path $envFile)) {
  $turl = Read-Host 'URL de Turso (libsql://...)'
  $ttok = Read-Host 'Token de Turso'
  Set-Content $envFile @("TURSO_DATABASE_URL=$turl", "TURSO_AUTH_TOKEN=$ttok") -Encoding ASCII
}
Get-Content $envFile | ForEach-Object {
  if ($_ -match '^(\w+)=(.*)$') { [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process') }
}
[Environment]::SetEnvironmentVariable('PORT', '3000', 'Process')
# Modo servidor (guarda local + sincroniza a la nube) solo si NO es un cliente.
# Un cliente lleva la direccion del servidor en "servidor.txt" o API_UPSTREAM en .env.local.
$srvFile = Join-Path $root 'servidor.txt'
$esCliente = $false
if (Test-Path $srvFile) { $a = ((Get-Content $srvFile -Raw) -split "`r?`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ } | Select-Object -First 1); if ($a) { $esCliente = $true } }
if (-not $esCliente -and -not $env:API_UPSTREAM) { [Environment]::SetEnvironmentVariable('LOCAL_PRIMARY', '1', 'Process') }

if (-not (Test-Path (Join-Path $root 'node_modules\@libsql\client'))) {
  cmd /c "npm.cmd install --no-audit --no-fund"
  if (-not (Test-Path (Join-Path $root 'node_modules\@libsql\client'))) {
    cmd /c "npm.cmd install --no-audit --no-fund --registry=https://registry.npmjs.org"
  }
}

if ($aplicadas -and (Escucha)) {
  Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Milliseconds 300
}
if (-not (Escucha)) {
  Start-Process node -ArgumentList 'server.mjs' -WorkingDirectory $root -WindowStyle Hidden
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while (-not (Escucha) -and $sw.ElapsedMilliseconds -lt 30000) { Start-Sleep -Milliseconds 50 }
}

Start-Process powershell -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ('"' + (Join-Path $PSScriptRoot 'actualizar.ps1') + '"') -WindowStyle Hidden

if ($env:NOBROWSER -eq '1') { exit 0 }
$chrome = @(
  (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
  (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe'),
  (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe')
) | Where-Object { Test-Path $_ } | Select-Object -First 1
if ($chrome) { Start-Process $chrome -ArgumentList "--app=$url" } else { Start-Process $url }
exit 0
