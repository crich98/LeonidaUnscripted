@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js was not found. Install Node.js 20 or newer and try again.
  pause
  exit /b 1
)
echo Starting Leonida Unscripted. Press Ctrl+C to stop.
node server.mjs --open
pause
