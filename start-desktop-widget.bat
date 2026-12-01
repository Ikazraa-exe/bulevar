@echo off
title Daily Update Widget - Pontianak & Kubu Raya
cd /d "%~dp0"

echo ========================================================
echo   DAILY UPDATE OVERLAY WIDGET (PONTIANAK - KUBU RAYA)
echo ========================================================

:: 1. Jika Electron sudah terpasang di node_modules, jalankan Floating Overlay Electron
if exist "node_modules\electron\dist\electron.exe" (
    echo [INFO] Menjalankan Electron Floating Desktop Overlay...
    start "" "node_modules\electron\dist\electron.exe" .
    exit /b 0
)

:: 2. Jalankan server lokal ringan berbasis Node.js di port 4789 + buka dalam Mode App Widget Desktop (Edge/Chrome)
echo [INFO] Menjalankan Local Live Server (Port 4789) dan membuka Desktop App Widget...
start "PTK-KKR Widget Server" /min cmd /c "node server.js"
timeout /t 1 /nobreak >nul

:: Coba buka dengan Microsoft Edge App Mode (Frameless Compact Window)
where msedge >nul 2>nul
if %ERRORLEVEL% EQU 0 (
    start "" msedge --app="http://localhost:4789/index.html" --window-size=480,820 --window-position=1380,20
    exit /b 0
)

:: Fallback ke Google Chrome App Mode
if exist "C:\Program Files\Google\Chrome\Application\chrome.exe" (
    start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --app="http://localhost:4789/index.html" --window-size=480,820 --window-position=1380,20
    exit /b 0
)

:: Fallback ke browser default
start "" "http://localhost:4789/index.html"
