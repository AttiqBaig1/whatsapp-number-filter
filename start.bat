@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js install nahi hai. https://nodejs.org se LTS install karein. & pause & exit /b)
if not exist node_modules (echo Installing... & call npm install)
start "" http://localhost:3000
node server.js
pause
