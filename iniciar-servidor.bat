@echo off
rem Abre el presupuesto de Vinader como una app en esta PC:
rem servidor local conectado a la nube (Turso) + ventana sin barra de direcciones.
setlocal
cd /d "%~dp0"

if not exist ".env.local" (
  echo Primera vez: configura la conexion con la nube.
  set /p TURL=URL de Turso - libsql://...:
  set /p TTOKEN=Token de Turso:
  >".env.local" echo TURSO_DATABASE_URL=%TURL%
  >>".env.local" echo TURSO_AUTH_TOKEN=%TTOKEN%
)

where node >nul 2>nul
if errorlevel 1 (
  start "" https://nodejs.org/es
  powershell -NoProfile -Command "Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('Falta Node.js. Se abrio la pagina para instalarlo.','Presupuesto Vinader')"
  exit /b 1
)

rem Instala lo necesario. Si falla, reintenta con el registro oficial y limpiando cache.
if exist "node_modules\@libsql\client" goto deps_ok
set intento=0
:instalar
set /a intento+=1
echo Instalando lo necesario (intento %intento%)...
call npm.cmd install --no-audit --no-fund
if exist "node_modules\@libsql\client" goto deps_ok
if %intento% lss 3 (
  echo Reintentando con el registro oficial de npm...
  call npm.cmd install --no-audit --no-fund --registry=https://registry.npmjs.org
)
if exist "node_modules\@libsql\client" goto deps_ok
if %intento% lss 5 (
  echo Limpiando cache y volviendo a intentar...
  call npm.cmd cache clean --force >nul 2>nul
  ping -n 4 127.0.0.1 >nul
  goto instalar
)
powershell -NoProfile -Command "Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('No se pudo instalar automaticamente. Revisa la conexion a internet o reinstala Node.js LTS desde nodejs.org','Presupuesto Vinader')"
exit /b 1
:deps_ok

for /f "usebackq tokens=1,* delims==" %%a in (".env.local") do set "%%a=%%b"
set "PORT=3000"

rem Servidor sin ventana visible (se detiene con el boton Cerrar o detener-servidor.bat).
powershell -NoProfile -Command "if (-not (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue)) { Start-Process node -ArgumentList 'server.mjs' -WorkingDirectory '%~dp0' -WindowStyle Hidden }"

rem Esperar solo hasta que el servidor responda.
set /a espera=0
:esperar
curl.exe -s -o nul http://localhost:3000/ && goto servidor_listo
set /a espera+=1
if %espera% geq 100 goto servidor_listo
ping -n 1 127.0.0.1 >nul
goto esperar
:servidor_listo

rem Actualiza la app en segundo plano (si hay internet); se aplica al abrirla la proxima vez.
if exist "%~dp0tools\actualizar.ps1" start "" /b powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0tools\actualizar.ps1"
if exist "%~dp0actualizar.ps1" start "" /b powershell -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0actualizar.ps1"

if "%NOBROWSER%"=="1" exit /b 0
rem La app abre solo el Presupuesto; los datos se comparten con la web por la base en la nube.
set "URL=http://localhost:3000/?app=1#/presupuesto"
set "CHROME=%ProgramFiles%\Google\Chrome\Application\chrome.exe"
if not exist "%CHROME%" set "CHROME=%LocalAppData%\Google\Chrome\Application\chrome.exe"
set "EDGE=%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe"
if exist "%CHROME%" ( start "" "%CHROME%" --app=%URL% ) else if exist "%EDGE%" ( start "" "%EDGE%" --app=%URL% ) else ( start "" "%URL%" )
exit /b 0
