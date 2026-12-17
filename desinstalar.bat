@echo off
setlocal
set "APP=%LOCALAPPDATA%\Presupuesto Vinader"
set "TMPD=%TEMP%\pv-desinstalar"

rem Se copia a Temp y se ejecuta desde ahi, para poder borrar la carpeta de la app.
if not "%~1"=="--ejecutar" (
  if not exist "%TMPD%" mkdir "%TMPD%"
  copy /Y "%~f0" "%TMPD%\desinstalar.bat" >nul
  start "" /min cmd /c ""%TMPD%\desinstalar.bat" --ejecutar"
  exit /b 0
)

powershell -NoProfile -Command "Add-Type -AssemblyName PresentationFramework; if ([System.Windows.MessageBox]::Show('Se va a desinstalar Presupuesto Vinader de esta PC. Los presupuestos guardados en la nube no se borran.', 'Presupuesto Vinader', 'YesNo', 'Question') -ne 'Yes') { exit 1 }"
if errorlevel 1 exit /b 0

powershell -NoProfile -Command "Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue | ForEach-Object { Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue }"

del /q "%USERPROFILE%\Desktop\Presupuesto Vinader.lnk" >nul 2>nul
del /q "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Presupuesto Vinader.lnk" >nul 2>nul
del /q "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Desinstalar Presupuesto Vinader.lnk" >nul 2>nul
reg delete "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\PresupuestoVinader" /f >nul 2>nul

cd /d "%TEMP%"
rmdir /s /q "%APP%" >nul 2>nul

powershell -NoProfile -Command "Add-Type -AssemblyName PresentationFramework; [System.Windows.MessageBox]::Show('Presupuesto Vinader se desinstalo de esta PC.', 'Presupuesto Vinader')" >nul
start "" /min cmd /c "timeout /t 2 /nobreak >nul & rmdir /s /q ""%TMPD%"""
exit /b 0
