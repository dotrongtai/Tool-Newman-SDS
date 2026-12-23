@echo off
chcp 65001 >nul
title EasyPOS - Chay test tu dong (giu cua so nay mo)
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo [LOI] May chua cai Node.js. Tai ban LTS tai https://nodejs.org roi chay lai file nay.
  pause
  exit /b 1
)
node -e "process.exit(+process.versions.node.split(String.fromCharCode(46))[0] < 16 ? 1 : 0)"
if errorlevel 1 (
  echo [LOI] Can Node.js 16 tro len. Tai ban LTS tai https://nodejs.org
  pause
  exit /b 1
)
set CAI=
if not exist node_modules\newman set CAI=1
if not exist node_modules\playwright-core set CAI=1
if defined CAI (
  echo Dang cai thu vien lan dau, vui long cho...
  if exist package-lock.json (call npm ci --no-fund --no-audit) else (call npm install --no-fund --no-audit)
  if errorlevel 1 (
    echo [LOI] Cai thu vien that bai. Kiem tra mang / proxy cong ty.
    pause
    exit /b 1
  )
)
node server.js %*
pause
