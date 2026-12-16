@echo off
chcp 65001 >nul
cd /d "%~dp0"
title SepetLab v3.0 - Grup 11

echo ========================================================
echo   SepetLab v3.0 - E-Ticaret Sepet ve Kupon Motoru
echo   Yazilim Kalitesi ve Sinamasi - Grup 11
echo ========================================================
echo.

if not exist "package.json" (
  echo [HATA] package.json bulunamadi!
  echo Lutfen once ZIP dosyasini bir klasore cikartin, ardindan BASLAT.bat dosyasini calistirin.
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo [HATA] Node.js yuklu degil! Lutfen https://nodejs.org adresinden Node.js 18+ yukleyin.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo [1/2] Bagimliliklar yukleniyor (npm install)...
  call npm install
  if errorlevel 1 (
    echo [HATA] npm install basarisiz oldu.
    pause
    exit /b 1
  )
)

echo [2/2] Sunucu baslatiliyor: http://localhost:3000
echo Tarayiciniz 3 saniye icinde acilacaktir. Durdurmak icin Ctrl+C yapabilirsiniz.
echo.
start "" cmd /c "timeout /t 3 /nobreak >nul && start http://localhost:3000"
call npm run dev
pause
