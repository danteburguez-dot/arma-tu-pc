@echo off
rem Marca esta PC como SERVIDOR (guarda local + sube a la nube + recibe a los clientes).
rem Se ejecuta una sola vez en la PC que va a ser el servidor.
setlocal
set "ENV=%LOCALAPPDATA%\Presupuesto Vinader\.env.local"
if not exist "%ENV%" (
  echo No se encontro la app instalada. Instalala primero con instalar.bat.
  pause
  exit /b 1
)
findstr /c:"LOCAL_PRIMARY=1" "%ENV%" >nul 2>nul || echo LOCAL_PRIMARY=1>>"%ENV%"
echo Listo: esta PC quedo marcada como SERVIDOR.
echo Se va a reiniciar la app.
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"
start "" "%LOCALAPPDATA%\Presupuesto Vinader\abrir-app.vbs"
exit /b 0
