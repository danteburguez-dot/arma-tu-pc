@echo off
rem Detiene el servidor local de la app de Vinader (puerto 3000).
powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force }"
echo Servidor detenido.
pause
