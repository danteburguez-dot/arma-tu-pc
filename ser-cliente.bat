@echo off
rem Quita la marca de servidor: esta PC pasa a modo automatico (cliente o nube).
rem Se usa si queres que esta PC deje de ser el servidor.
setlocal
set "ENV=%LOCALAPPDATA%\Presupuesto Vinader\.env.local"
if exist "%ENV%" (
  powershell -NoProfile -Command "$c = Get-Content '%ENV%' | Where-Object { $_ -notmatch '^LOCAL_PRIMARY' }; Set-Content '%ENV%' $c -Encoding ASCII"
)
echo Listo: esta PC ya no es el servidor. Se va a reiniciar la app.
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"
start "" "%LOCALAPPDATA%\Presupuesto Vinader\abrir-app.vbs"
exit /b 0
