@echo off
title OrnaOS — Nexovio Digital Solutions
cd /d "%~dp0"

echo ==================================================
echo   Starting OrnaOS (Local Jewellery Management)
echo ==================================================

REM 1. Start local PostgreSQL if pgdata exists
if exist "runtime\pgsql\bin\pg_ctl.exe" (
  runtime\pgsql\bin\pg_ctl.exe -D "data\pgdata" status >nul 2>&1
  if errorlevel 1 (
    echo [1/4] Starting local PostgreSQL 17 server...
    runtime\pgsql\bin\pg_ctl.exe -D "data\pgdata" -l "data\postgres.log" -o "-p 5432" start
  ) else (
    echo [1/4] PostgreSQL already running.
  )
)

REM 2. Start Ollama if installed
if exist "%LOCALAPPDATA%\Programs\Ollama\ollama.exe" (
  tasklist /FI "IMAGENAME eq ollama.exe" 2>NUL | find /I /N "ollama.exe">NUL
  if errorlevel 1 (
    echo [2/4] Starting local Ollama AI service...
    start "OrnaOS-Ollama" /MIN "%LOCALAPPDATA%\Programs\Ollama\ollama.exe" serve
  ) else (
    echo [2/4] Ollama AI already running.
  )
)

REM 3. Build production bundle if missing
if not exist ".next-prod\BUILD_ID" (
  echo [3/4] Building OrnaOS production bundle...
  call npm run build
)

REM 4. Start Background Automation Worker + Web App
echo [4/4] Starting OrnaOS Background Worker & Web Server on http://localhost:3000 ...
start "OrnaOS-Worker" /MIN cmd /c "npm run worker"
start "OrnaOS-Web" /MIN cmd /c "npm run start"

timeout /t 3 /nobreak >nul
start "" "http://localhost:3000"
echo OrnaOS is running! Use stop-ornaos.bat to shut down cleanly.
