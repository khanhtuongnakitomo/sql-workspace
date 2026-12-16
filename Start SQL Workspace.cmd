@echo off
setlocal
set "PORT=4319"
cd /d "%~dp0"
rem Reuse the local workspace if it is already running.
curl.exe -fs --max-time 2 "http://127.0.0.1:4319/api/hint?set=fluency&id=1" | findstr /C:"hint" >nul
if not errorlevel 1 (
  start "" http://localhost:4319
  exit /b 0
)
if not exist node_modules\@electric-sql\pglite\package.json goto install
if not exist node_modules\bootstrap-icons\font\fonts\bootstrap-icons.woff2 goto install
if not exist node_modules\@fontsource-variable\open-sans\files\open-sans-latin-wght-normal.woff2 goto install
goto launch
:install
echo Installing the SQL Workspace dependencies...
call npm ci --no-audit --no-fund
if errorlevel 1 (
  pause
  exit /b 1
)
:launch
node workspace/server.mjs --open
if errorlevel 1 pause
