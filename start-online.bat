@echo off
cd /d "%~dp0"
title WhatsApp Filter - Online
where node >nul 2>nul || (echo Node.js install nahi hai. https://nodejs.org se LTS install karein. & pause & exit /b)
if not exist node_modules (echo Installing... & call npm install)

if not exist cloudflared.exe (
  echo Cloudflare tunnel download ho raha hai...
  curl -L -o cloudflared.exe https://github.com/cloudflare/cloudflared/releases/latest/download/cloudflared-windows-amd64.exe
)

if exist password.txt (set /p APP_PASSWORD=<password.txt)
if "%APP_PASSWORD%"=="" (
  set /p APP_PASSWORD=Website ka password rakhein: 
)
if "%APP_PASSWORD%"=="" (echo Password zaroori hai. & pause & exit /b)
echo %APP_PASSWORD%>password.txt

start "WhatsApp Filter Server" cmd /k "set APP_PASSWORD=%APP_PASSWORD%&& node server.js"
timeout /t 3 >nul

echo.
echo ==================================================================
echo  Neeche https://....trycloudflare.com wala link aayega.
echo  Wo link kisi bhi phone/computer par kholein.
echo  Username kuch bhi likhein, password wahi jo aap ne rakha.
echo  Ye window band karne se link band ho jayega.
echo ==================================================================
echo.
cloudflared.exe tunnel --url http://localhost:3000
pause
