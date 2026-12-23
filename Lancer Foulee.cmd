@echo off
title Foulee
cd /d "%~dp0"
where node >nul 2>nul || (echo Node.js est requis : https://nodejs.org & pause & exit /b 1)
node server.mjs --open
if errorlevel 1 pause
