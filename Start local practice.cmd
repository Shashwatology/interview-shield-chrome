@echo off
cd /d "%~dp0"
where node >nul 2>nul || (echo Install Node.js 24 or newer, then open this file again. & pause & exit /b 1)
node server/demo.mjs
if errorlevel 1 pause
