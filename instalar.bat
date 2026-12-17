@echo off
setlocal
set "DEST=%LOCALAPPDATA%\Presupuesto Vinader"
if not exist "%DEST%" mkdir "%DEST%"
xcopy "%~dp0*.*" "%DEST%\" /E /Y /I >nul
xcopy "%~dp0node_modules" "%DEST%\node_modules\" /E /Y /I >nul
if exist "%~dp0env.local" copy /Y "%~dp0env.local" "%DEST%\.env.local" >nul
if exist "%DEST%\env.local" del "%DEST%\env.local" >nul 2>nul
powershell -NoProfile -Command "$ws=New-Object -ComObject WScript.Shell; $base=Join-Path $env:LOCALAPPDATA 'Presupuesto Vinader'; $menu=Join-Path $env:APPDATA 'Microsoft\Windows\Start Menu\Programs'; $app=Join-Path $base 'abrir-app.vbs'; $des=Join-Path $base 'desinstalar.bat'; $s=$ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Desktop')) 'Presupuesto Vinader.lnk')); $s.TargetPath=$app; $s.WorkingDirectory=$base; $s.IconLocation=(Join-Path $base 'vinader.ico')+',0'; $s.Save(); $s=$ws.CreateShortcut((Join-Path $menu 'Presupuesto Vinader.lnk')); $s.TargetPath=$app; $s.WorkingDirectory=$base; $s.IconLocation=(Join-Path $base 'vinader.ico')+',0'; $s.Save(); $s=$ws.CreateShortcut((Join-Path $menu 'Desinstalar Presupuesto Vinader.lnk')); $s.TargetPath=$des; $s.WorkingDirectory=$base; $s.IconLocation=(Join-Path $base 'vinader.ico')+',0'; $s.Save()"
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\PresupuestoVinader" /v DisplayName /t REG_SZ /d "Presupuesto Vinader" /f >nul
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\PresupuestoVinader" /v Publisher /t REG_SZ /d "Vinader Computacion" /f >nul
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\PresupuestoVinader" /v DisplayIcon /t REG_SZ /d "%DEST%\vinader.ico" /f >nul
reg add "HKCU\Software\Microsoft\Windows\CurrentVersion\Uninstall\PresupuestoVinader" /v UninstallString /t REG_SZ /d "\"%DEST%\desinstalar.bat\"" /f >nul
start "" "%DEST%\abrir-app.vbs"
exit /b 0
