@echo off
setlocal
rem Sic Bo Simulator - one-click start (virtual money only). Works from any folder: the script locates the project itself.
cd /d "%~dp0.."
title Sic Bo Simulator (virtual money)

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js 20 or newer is required but was not found. Install it from https://nodejs.org and run this file again.
  pause & exit /b 1
)

if not exist node_modules (
  echo Installing dependencies ^(first run only^)...
  call npm install --no-audit --no-fund
  if errorlevel 1 ( echo npm install failed. & pause & exit /b 1 )
)

echo Building the production bundle...
call npm run build
if errorlevel 1 ( echo Build failed. & pause & exit /b 1 )

echo.
echo ============================================================
echo  Sic Bo Simulator is starting at  http://localhost:4173
echo  Virtual money only. Close this window to stop the server.
echo ============================================================
start "" cmd /c "ping -n 4 127.0.0.1 >nul & start http://localhost:4173"
call npm run preview
endlocal
