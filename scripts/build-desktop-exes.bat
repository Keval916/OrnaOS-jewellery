@echo off
title OrnaOS Windows Desktop Installer Builder
echo ============================================
echo  OrnaOS — Build Shareable Windows .exe Files
echo ============================================
echo.
echo [1/2] Building OrnaOS Cloud Setup (.exe)...
call npx electron-builder --config electron/electron-builder-cloud.yml --win
if errorlevel 1 (
  echo Cloud EXE build failed.
  pause
  exit /b 1
)
echo.
echo [2/2] Building OrnaOS Next.js production bundle + Offline Setup (.exe)...
call npm run build
if errorlevel 1 (
  echo Next.js production build failed.
  pause
  exit /b 1
)
call npx electron-builder --config electron/electron-builder.yml --win
if errorlevel 1 (
  echo Offline EXE build failed.
  pause
  exit /b 1
)
echo.
echo DONE! Both installers are saved in the "release" folder.
explorer release
pause
