@echo off
setlocal EnableDelayedExpansion
title InventaApp - Sistem Manajemen Inventaris
cd /d "%~dp0"

echo ========================================================
echo   INVENTA APP - SISTEM MANAJEMEN INVENTARIS ^& ASET
echo ========================================================
echo.

:: 1. Cek keberadaan Node.js di komputer
where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js belum terpasang di komputer ini.
  echo Silakan unduh dan pasang Node.js LTS (v20+ atau v22) dari:
  echo https://nodejs.org/
  echo.
  pause
  exit /b 1
)

for /f "tokens=v" %%i in ('node -v') do set NODE_VER=%%i
echo [INFO] Node.js versi !NODE_VER! terdeteksi.

:: 2. Cek apakah folder node_modules ada (dependensi terpasang)
if not exist "node_modules\" (
  echo [INFO] Direktori node_modules belum ada.
  echo Sedang memasang dependensi secara otomatis...
  echo Harap tunggu beberapa saat...
  echo.
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo.
    echo [ERROR] Gagal memasang dependensi. Pastikan koneksi internet aktif.
    pause
    exit /b 1
  )
  echo [INFO] Dependensi berhasil dipasang!
  echo.
)

:: 3. Buka browser otomatis setelah 3 detik
start /b "" cmd /c "timeout /t 3 /nobreak >nul & start http://localhost:3000"

:: 4. Jalankan server aplikasi secara langsung dengan Node ^& tsx (Tanpa bergantung pada npm script)
echo [INFO] Menjalankan server aplikasi di http://localhost:3000 ...
echo [INFO] Jangan tutup jendela Command Prompt ini selama aplikasi digunakan.
echo.

node node_modules\tsx\dist\cli.mjs server.ts

if errorlevel 1 (
  echo.
  echo [ERROR] Server berhenti dengan kesalahan.
  pause
  exit /b 1
)

pause
