@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
set "PYTHONUTF8=1"
set "PYTHONHOME="
set "PYTHONPATH="
set "PYTHONNOUSERSITE=1"
if not exist ".runtime\python\tools\python.exe" (
  powershell.exe -NoProfile -ExecutionPolicy Bypass -File "scripts\bootstrap.ps1"
  if errorlevel 1 goto failed
)
".runtime\python\tools\python.exe" -u scripts\launch.py %*
if errorlevel 1 goto failed
exit /b 0
:failed
echo AIGO could not start. See the message above and README.md.
pause
exit /b 1
