@echo off
title Stop OrnaOS
cd /d "%~dp0"

echo Stopping OrnaOS Web Server and Background Worker...
taskkill /FI "WINDOWTITLE eq OrnaOS-Web*" /T /F >nul 2>&1
taskkill /FI "WINDOWTITLE eq OrnaOS-Worker*" /T /F >nul 2>&1

if exist "runtime\pgsql\bin\pg_ctl.exe" (
  echo Stopping local PostgreSQL server cleanly...
  runtime\pgsql\bin\pg_ctl.exe -D "data\pgdata" stop -m fast >nul 2>&1
)

echo OrnaOS stopped cleanly.
pause
