@echo off
rem ===========================================================================
rem  SIAE - Inicio con doble clic (Windows)
rem  Enciende el backend (puerto 3000) y el frontend (puerto 5173) en dos
rem  ventanas y abre la pagina. Para apagar SIAE, cierra esas dos ventanas.
rem  Requisitos: MySQL80 encendido y backend\.env configurado (ver README).
rem ===========================================================================
title SIAE - Inicio
cd /d "%~dp0"

where npm >nul 2>nul
if errorlevel 1 (
  echo No se encontro Node.js / npm. Instala Node.js 20 o superior: https://nodejs.org
  pause
  exit /b 1
)

if not exist "backend\.env" (
  echo Falta backend\.env. Copia .env.example a backend\.env y llenalo ^(ver README^).
  pause
  exit /b 1
)

rem --- Backend -----------------------------------------------------------------
netstat -ano | findstr /r /c:":3000 .*LISTENING" >nul
if errorlevel 1 (
  if exist "backend\node_modules" (
    start "SIAE backend (no cerrar)" /d "%~dp0backend" cmd /k npm run dev
  ) else (
    start "SIAE backend (no cerrar)" /d "%~dp0backend" cmd /k "npm install && npm run dev"
  )
) else (
  echo El backend ya estaba encendido en el puerto 3000.
)

rem --- Frontend ----------------------------------------------------------------
netstat -ano | findstr /r /c:":5173 .*LISTENING" >nul
if errorlevel 1 (
  if exist "frontend\node_modules" (
    start "SIAE frontend (no cerrar)" /d "%~dp0frontend" cmd /k npm run dev
  ) else (
    start "SIAE frontend (no cerrar)" /d "%~dp0frontend" cmd /k "npm install && npm run dev"
  )
) else (
  echo El frontend ya estaba encendido en el puerto 5173.
)

rem --- Espera a que la pagina responda (max. ~60 s) y la abre -------------------
echo Encendiendo SIAE, espera unos segundos...
for /l %%i in (1,1,30) do (
  powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing -TimeoutSec 2 http://localhost:5173 | Out-Null; exit 0 } catch { exit 1 }" >nul 2>nul
  if not errorlevel 1 goto abrir
  timeout /t 2 /nobreak >nul
)
echo La pagina tardo demasiado. Revisa las ventanas "SIAE backend" y "SIAE frontend".
pause
exit /b 1

:abrir
start "" http://localhost:5173
exit /b 0
