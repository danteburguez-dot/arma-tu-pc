@echo off
rem Arranque de la app. La logica esta en tools\lanzar.ps1 (se actualiza sola).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\lanzar.ps1"
exit /b %errorlevel%
