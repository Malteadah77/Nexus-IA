@echo off
title Nexus IA v2.1 - Sistema Institucional E.P. Ingenieria Agroindustrial (UNS)
echo =========================================================================
echo       NEXUS IA v2.1: SISTEMA INSTITUCIONAL CON CHATBOT RAG (UNS)
echo          Escuela Profesional de Ingenieria Agroindustrial
echo =========================================================================
echo.
echo [1/4] Verificando entorno de ejecucion...
python --version >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Python no esta disponible en el PATH del sistema.
    echo Asegurate de tener Python 3.10+ instalado y anadido al PATH.
    pause
    exit /b 1
)
echo [OK] Python detectado correctamente.

echo.
echo [2/4] Verificando y liberando el puerto 8000 si estuviera ocupado...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$conns = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue; if ($conns) { $pids = $conns | Where-Object { $_.OwningProcess -gt 0 } | Select-Object -ExpandProperty OwningProcess -Unique; foreach ($p in $pids) { Write-Host (' -> Liberando puerto 8000 (PID: ' + $p + ')') -ForegroundColor Yellow; Stop-Process -Id $p -Force -ErrorAction SilentlyContinue } }"

echo.
echo [3/4] Iniciando Servidor Backend FastAPI (src\backend\app\main.py) en puerto 8000...
pushd "%~dp0src\backend"
start "Nexus IA - Servidor Backend (FastAPI)" cmd /k "python -m uvicorn app.main:app --host 127.0.0.1 --port 8000"
popd

echo.
echo [4/4] Esperando que el servidor este listo y responda...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$ready = $false; for ($i=0; $i -lt 30; $i++) { try { $r = Invoke-WebRequest -Uri 'http://127.0.0.1:8000/api/health' -UseBasicParsing -TimeoutSec 2; if ($r.StatusCode -eq 200) { $ready = $true; Write-Host '[OK] Servidor Nexus IA listo y respondiendo correctamente.' -ForegroundColor Green; break } } catch { Start-Sleep -Milliseconds 500 } }; if (-not $ready) { Write-Host '[AVISO] El servidor esta tardando en iniciar, revisa la ventana de Uvicorn.' -ForegroundColor Yellow }"

echo.
echo [OK] Abriendo la Interfaz Web en el navegador...
start http://localhost:8000

echo.
echo =========================================================================
echo   Nexus IA v2.1 ejecutandose en: http://localhost:8000
echo   Documentacion Swagger de APIs: http://localhost:8000/docs
echo   Para apagar el sistema por completo, ejecuta: detener_nexus.bat
echo =========================================================================
pause
