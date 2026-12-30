@echo off
cd /d "%~dp0"
echo This starts Leonida Unscripted on your local network.
echo Only use trusted private Wi-Fi. Do not forward the port to the internet.
where node >nul 2>nul
if errorlevel 1 (
  echo Install Node.js 20 or newer first.
  pause
  exit /b 1
)
node server.mjs --lan
pause
