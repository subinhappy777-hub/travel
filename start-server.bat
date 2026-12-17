@echo off
setlocal
cd /d "%~dp0"
title MoaMap local server
echo Starting MoaMap at http://127.0.0.1:4317
node server.js 4317
if errorlevel 1 (
  echo.
  echo Could not start the server. Install Node.js 18 or later, then try again.
  pause
)
