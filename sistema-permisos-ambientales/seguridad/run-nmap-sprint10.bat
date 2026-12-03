@echo off
setlocal EnableExtensions EnableDelayedExpansion

REM ============================================================================
REM Sprint 10 (Track 5 - SecOps): Auditoria Nmap corregida con deteccion -sV
REM Sistema Digital de Gestion y Evaluacion de Permisos Ambientales (MiAmbiente)
REM Uso opcional: run-nmap-sprint10.bat [HOST] [PUERTOS]
REM Ejemplo:      run-nmap-sprint10.bat 127.0.0.1 3000,3306
REM ============================================================================

set "SCRIPT_DIR=%~dp0"
set "EVIDENCIAS_DIR=%SCRIPT_DIR%evidencias"

set "TARGET_HOST=%~1"
if "%TARGET_HOST%"=="" set "TARGET_HOST=127.0.0.1"

set "TARGET_PORTS=%~2"
if "%TARGET_PORTS%"=="" set "TARGET_PORTS=3000,3306"

echo ============================================================================
echo  MiAmbiente SecOps - Escaneo Nmap Sprint 10 (Deteccion de Servicios -sV)
echo ============================================================================
echo  Objetivo : %TARGET_HOST%
echo  Puertos  : %TARGET_PORTS%
echo  Scripts  : http-headers, http-security-headers, http-methods, http-title
echo ============================================================================
echo.

REM 1. Localizar binario de Nmap en PATH o rutas estandar de Windows
set "NMAP_BIN=nmap"
where nmap >nul 2>&1
if errorlevel 1 (
    if exist "C:\Program Files (x86)\Nmap\nmap.exe" (
        set "NMAP_BIN=C:\Program Files (x86)\Nmap\nmap.exe"
    ) else if exist "C:\Program Files\Nmap\nmap.exe" (
        set "NMAP_BIN=C:\Program Files\Nmap\nmap.exe"
    ) else (
        echo [ERROR] No se encontro Nmap en el PATH ni en las rutas estandar de Windows.
        echo         Instale Nmap desde https://nmap.org/download.html y reinicie la terminal.
        exit /b 1
    )
)

REM 2. Asegurar carpeta de evidencias local (excluida en .gitignore)
if not exist "%EVIDENCIAS_DIR%" (
    mkdir "%EVIDENCIAS_DIR%" || (
        echo [ERROR] No se pudo crear el directorio de evidencias: %EVIDENCIAS_DIR%
        exit /b 1
    )
)

REM 3. Generar sello temporal independiente de la configuracion regional
set "TS=manual"
for /f "usebackq delims=" %%I in (`powershell -NoProfile -Command "Get-Date -Format 'yyyyMMdd-HHmmss'" 2^>nul`) do set "TS=%%I"

set "OUT_FILE=%EVIDENCIAS_DIR%\nmap-sprint10-%TS%.txt"
set "LATEST_FILE=%EVIDENCIAS_DIR%\nmap-sprint10-latest.txt"

echo [INFO] Binario Nmap : %NMAP_BIN%
echo [INFO] Evidencia    : %OUT_FILE%
echo [INFO] Ejecutando escaneo TCP Connect (-sT) + Deteccion de Versiones (-sV)...
echo.

REM 4. Ejecutar escaneo Nmap corregido con -sV y scripts NSE de auditoria HTTP
"%NMAP_BIN%" -Pn -sT -sV --version-intensity 5 -p "%TARGET_PORTS%" --script=http-headers,http-security-headers,http-methods,http-title -oN "%OUT_FILE%" "%TARGET_HOST%"
if errorlevel 1 (
    echo.
    echo [ERROR] Nmap finalizo con un codigo de error. Verifique la red o los permisos locales.
    exit /b 1
)

copy /Y "%OUT_FILE%" "%LATEST_FILE%" >nul

echo.
echo ============================================================================
echo  RESUMEN RAPIDO DE CONTROLES SECOPS (ANALISIS AUTOMATICO DEL REPORTE)
echo ============================================================================

findstr /I /C:"3000/tcp" "%OUT_FILE%" >nul 2>&1
if not errorlevel 1 (
    echo [OK] Puerto 3000/tcp analizado con deteccion de servicio (-sV).
) else (
    echo [AVISO] No se encontro linea 3000/tcp en el resultado. Verifique si el backend esta activo.
)

findstr /I /C:"3306/tcp" "%OUT_FILE%" >nul 2>&1
if not errorlevel 1 (
    echo [OK] Puerto 3306/tcp (MySQL/MariaDB) registrado en la auditoria de superficie.
) else (
    echo [AVISO] Puerto 3306/tcp no aparecio en el escaneo.
)

findstr /I /C:"X-Powered-By" "%OUT_FILE%" >nul 2>&1
if not errorlevel 1 (
    echo [ALERTA] Se detecto cabecera X-Powered-By en la respuesta HTTP.
) else (
    echo [OK] Firma tecnologica X-Powered-By oculta (Helmet / app.disable activo).
)

findstr /I /C:"X-Content-Type-Options" "%OUT_FILE%" >nul 2>&1
if not errorlevel 1 (
    echo [OK] Cabecera defensiva X-Content-Type-Options detectada por Nmap NSE.
) else (
    echo [AVISO] X-Content-Type-Options no visible en salida NSE (verifique si Express respondia en 3000).
)

findstr /I /C:"Cross-Origin-Resource-Policy" "%OUT_FILE%" >nul 2>&1
if not errorlevel 1 (
    echo [OK] Cabecera Cross-Origin-Resource-Policy detectada por Nmap NSE.
) else (
    echo [AVISO] Cross-Origin-Resource-Policy no visible en salida NSE.
)

echo.
echo [LISTO] Evidencia completa guardada en:
echo         %OUT_FILE%
echo         %LATEST_FILE%
echo ============================================================================

exit /b 0