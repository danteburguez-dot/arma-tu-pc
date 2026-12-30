# Arranque de Presupuesto Vinader: aplica actualizaciones pendientes, levanta el servidor y abre la ventana.
param([string]$DirectorioPaquete)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Set-Location $root
$pend = Join-Path $root 'tools\pendiente'
$url = 'http://localhost:3000/?app=1#/presupuesto'

# Distribuciones oficiales portatiles. Se verifica SHASUMS256 antes de extraer.
function PaqueteNode($arquitectura) {
  switch ($arquitectura) {
    'AMD64' { $version = 'v24.24.0'; $arch = 'x64'; $hash = '97cde0e6f2bfc44422cdb37ea507ca06f257b8bd70852ee532d44684e46561fc' }
    'ARM64' { $version = 'v24.24.0'; $arch = 'arm64'; $hash = 'e182bd1026a6811c5ef22d8380dcc0bbb78006f752ee911f830f9b418e0da22f' }
    'x86'   { $version = 'v22.24.0'; $arch = 'x86'; $hash = '84d57b85e8e4feb8331359194863713979278f5d27e1c50a2cd9a83aacfb532d' }
    default { throw "Arquitectura de Windows no reconocida: $arquitectura" }
  }
  $nombre = "node-$version-win-$arch"
  return @{ Nombre = $nombre; Hash = $hash; Url = "https://nodejs.org/dist/$version/$nombre.zip" }
}
function DescargarNode($paquete, $archivo) {
  & curl.exe --fail --silent --show-error --location --proto '=https' --proto-redir '=https' --retry 2 --connect-timeout 15 --max-time 180 --output $archivo $paquete.Url
  if ($LASTEXITCODE -ne 0) { throw 'No se pudo descargar Node.js. Revisa la conexion o usa el ZIP completo de Presupuesto Vinader.' }
  if ((Get-FileHash -LiteralPath $archivo).Hash -ne $paquete.Hash) { throw 'Descarga de Node.js incompleta o incorrecta.' }
}
if ($DirectorioPaquete) {
  $paquete = PaqueteNode 'AMD64'
  DescargarNode $paquete (Join-Path $DirectorioPaquete ($paquete.Nombre + '.zip'))
  return
}
function NodeCompatible($exe) {
  if (!$exe -or !(Test-Path -LiteralPath $exe -PathType Leaf)) { return $false }
  try {
    & $exe --no-warnings -e "new (require('node:sqlite').DatabaseSync)(':memory:').close()" 2>$null
    return ($LASTEXITCODE -eq 0)
  } catch { return $false }
}
function ObtenerNode($faltanModulos) {
  $arquitectura = $env:PROCESSOR_ARCHITECTURE
  if ($env:PROCESSOR_ARCHITEW6432) { $arquitectura = $env:PROCESSOR_ARCHITEW6432 }
  $paquete = PaqueteNode $arquitectura
  $destino = Join-Path $PSScriptRoot $paquete.Nombre
  # npm solo se necesita para reparar dependencias; las instalaciones completas
  # arrancan con node.exe y su licencia, sin extraer miles de archivos.
  if ($faltanModulos -and !(Test-Path "$destino\node_modules\npm\bin\npm-cli.js")) { $destino += '-npm' }
  $exe = Join-Path $destino 'node.exe'
  if (NodeCompatible $exe) { return $exe }
  $incluido = Join-Path $PSScriptRoot ($paquete.Nombre + '.zip')
  if (!(Test-Path $incluido) -and !$faltanModulos) {
    $sistema = (Get-Command node.exe -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1).Source
    if (NodeCompatible $sistema) { return $sistema }
  }
  $temporal = Join-Path $PSScriptRoot ([guid]::NewGuid().ToString('N').Substring(0,12))
  New-Item -ItemType Directory -Path $temporal | Out-Null
  try {
    $zip = $incluido
    if (!(Test-Path $zip) -or (Get-FileHash -LiteralPath $zip).Hash -ne $paquete.Hash) {
      $zip = Join-Path $temporal 'node.zip'
      DescargarNode $paquete $zip
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $extraido = Join-Path $temporal $paquete.Nombre
    if ($faltanModulos) {
      [IO.Compression.ZipFile]::ExtractToDirectory($zip, $temporal)
    } else {
      New-Item -ItemType Directory -Path $extraido | Out-Null
      $archive = [IO.Compression.ZipFile]::OpenRead($zip)
      try {
        foreach ($file in 'node.exe','LICENSE') {
          $entry = $archive.GetEntry($paquete.Nombre + '/' + $file)
          [IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $extraido $file))
        }
      } finally { $archive.Dispose() }
    }
    if (!(NodeCompatible (Join-Path $extraido 'node.exe'))) { throw 'Esta version de Windows no puede ejecutar Node.js con SQLite.' }
    if ((Test-Path -LiteralPath $destino) -and !(NodeCompatible $exe)) {
      [IO.Directory]::Move($destino, (Join-Path $temporal 'anterior'))
    }
    try { [IO.Directory]::Move($extraido, $destino) }
    catch { if (!(NodeCompatible $exe)) { throw } } # Otra apertura puede haberlo instalado.
    return $exe
  } finally {
    Remove-Item -LiteralPath $temporal -Recurse -Force -ErrorAction SilentlyContinue
  }
}
function ErrorDeInicio($mensaje) {
  if ($env:NOBROWSER -eq '1') { throw $mensaje }
  Add-Type -AssemblyName PresentationFramework
  [System.Windows.MessageBox]::Show($mensaje, 'Presupuesto Vinader') | Out-Null
  exit 1
}

function Escucha {
  & curl.exe -s -o nul --max-time 0.3 http://127.0.0.1:3000/healthz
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

function IniciarServidor {
  $faltanModulos = !(Test-Path "$root\node_modules\@libsql\client\package.json") -or !(Test-Path "$root\node_modules\jimp\package.json")
  try {
    $node = ObtenerNode $faltanModulos
    if ($faltanModulos) {
      $bin = Split-Path $node -Parent
      $env:Path = "$bin;$env:Path"
      & $node (Join-Path $bin 'node_modules\npm\bin\npm-cli.js') ci --no-audit --no-fund
      if ($LASTEXITCODE -ne 0) { throw 'No se pudieron recuperar las dependencias. Revisa la conexion o vuelve a ejecutar instalar.bat desde el ZIP completo.' }
    }
  } catch { ErrorDeInicio $_.Exception.Message }

  $envFile = Join-Path $root '.env.local'
  if (Test-Path $envFile) {
    Get-Content $envFile | ForEach-Object {
      if ($_ -match '^(\w+)=(.*)$') { [Environment]::SetEnvironmentVariable($matches[1], $matches[2], 'Process') }
    }
  }
  [Environment]::SetEnvironmentVariable('PORT', '3000', 'Process')

  Start-Process -FilePath $node -ArgumentList 'server.mjs' -WorkingDirectory $root -WindowStyle Hidden
  $sw = [Diagnostics.Stopwatch]::StartNew()
  while (-not (Escucha)) {
    if ($sw.ElapsedMilliseconds -ge 30000) { ErrorDeInicio 'No se pudo iniciar el servidor local de Presupuesto Vinader.' }
    Start-Sleep -Milliseconds 20
  }
}

$activo = Escucha
if ($aplicadas -and $activo) {
  Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }
  Start-Sleep -Milliseconds 300
  $activo = $false
}
if (!$activo) { IniciarServidor }
if ($env:NOBROWSER -ne '1') {
  $chrome = @(
    (Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'),
    (Join-Path $env:LOCALAPPDATA 'Google\Chrome\Application\chrome.exe'),
    (Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe')
  ) | Where-Object { Test-Path $_ } | Select-Object -First 1
  if ($chrome) { Start-Process $chrome -ArgumentList "--app=$url" } else { Start-Process $url }
}
# El actualizador queda en segundo plano y no bloquea la apertura del navegador.
Start-Process powershell -ArgumentList '-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-File', ('"' + (Join-Path $PSScriptRoot 'actualizar.ps1') + '"') -WindowStyle Hidden
exit 0
