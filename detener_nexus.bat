@echo off
title Nexus IA - Detener Servidor y Procesos
echo =========================================================================
echo       NEXUS IA: APAGADO COMPLETO DEL SERVIDOR Y PROCESOS (UNS)
echo =========================================================================
echo.
echo [1/2] Buscando procesos de uvicorn y FastAPI en el puerto 8000...

powershell -NoProfile -ExecutionPolicy Bypass -Command "$conns = Get-NetTCPConnection -LocalPort 8000 -ErrorAction SilentlyContinue; $pids = $conns | Where-Object { $_.OwningProcess -gt 0 } | Select-Object -ExpandProperty OwningProcess -Unique; $uv = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -match 'uvicorn' -and ($_.CommandLine -match 'app\.main:app' -or $_.CommandLine -match 'main:app') }; $all = @(); if ($pids) { $all += $pids }; if ($uv) { $all += ($uv | Select-Object -ExpandProperty ProcessId) }; $all = $all | Select-Object -Unique; if ($all.Count -gt 0) { foreach ($p in $all) { Write-Host (' -> Deteniendo proceso PID: ' + $p) -ForegroundColor Yellow; Stop-Process -Id $p -Force -ErrorAction SilentlyContinue }; Write-Host '[OK] Servidor FastAPI / Uvicorn detenido correctamente.' -ForegroundColor Green } else { Write-Host '[INFO] No habia servidores de Nexus IA activos en segundo plano.' -ForegroundColor Cyan }"

echo.
echo [2/2] Verificando liberacion del puerto 8000...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$active = Get-NetTCPConnection -LocalPort 8000 -State Listen -ErrorAction SilentlyContinue | Where-Object { $_.OwningProcess -gt 0 }; if (-not $active) { Write-Host '[OK] Puerto 8000 liberado por completo. Todo apagado.' -ForegroundColor Green } else { Write-Host '[AVISO] Hay procesos pendientes en el puerto 8000.' -ForegroundColor Yellow }"

echo.
echo =========================================================================
echo   Nexus IA ha sido cerrado por completo sin procesos en segundo plano.
echo =========================================================================
ping 127.0.0.1 -n 3 > nul
