@echo off
setlocal
cd /d "%~dp0"
title ExamForge Studio
echo ==========================================================
echo   ExamForge Studio - Math ^& C99 Interactive Exam System
echo ==========================================================
echo.

if not exist "%~dp0server\index.js" (
    echo [ERROR] server\index.js not found!
    echo [TIP] Please EXTRACT the entire ZIP archive first, then double-click start.bat.
    echo       Do NOT run start.bat directly inside the ZIP preview window.
    echo.
    pause
    exit /b 1
)

set "NODE_BIN="
if exist "%~dp0tools\node\node.exe" (
    set "NODE_BIN=%~dp0tools\node\node.exe"
) else (
    where node >nul 2>nul
    if not errorlevel 1 set "NODE_BIN=node"
)

if "%NODE_BIN%"=="" (
    if exist "%~dp0setup.bat" (
        echo [INFO] Node.js not found. Launching setup.bat ...
        call "%~dp0setup.bat"
        exit /b %ERRORLEVEL%
    ) else (
        echo [ERROR] Node.js runtime not found ^(tools\node\node.exe missing^).
        echo         Please re-extract the complete ZIP archive.
        pause
        exit /b 1
    )
)

if not exist "%~dp0server\node_modules" (
    if exist "%~dp0setup.bat" (
        echo [INFO] First run detected. Running setup.bat ...
        call "%~dp0setup.bat"
        exit /b %ERRORLEVEL%
    ) else (
        echo [ERROR] server\node_modules missing. Please re-extract the full ZIP.
        pause
        exit /b 1
    )
)

if not exist "%~dp0client\dist\index.html" (
    if exist "%~dp0setup.bat" (
        echo [INFO] Frontend bundle missing. Running setup.bat ...
        call "%~dp0setup.bat"
        exit /b %ERRORLEVEL%
    ) else (
        echo [ERROR] client\dist\index.html missing. Please re-extract the full ZIP.
        pause
        exit /b 1
    )
)

if not exist "%~dp0data\exams" mkdir "%~dp0data\exams"
if not exist "%~dp0data\attempts" mkdir "%~dp0data\attempts"
if not exist "%~dp0data\assets" mkdir "%~dp0data\assets"
if not exist "%~dp0data\mistakes.json" echo []> "%~dp0data\mistakes.json"

if "%OPEN_BROWSER%"=="" set "OPEN_BROWSER=1"
set "EXAMFORGE_MANAGED_RESTART=1"
echo [INFO] Starting server... Browser will open automatically once ready.
echo [INFO] URL: http://localhost:3456
echo [INFO] Keep this window open while using ExamForge Studio.
echo.
:run_server
"%NODE_BIN%" "%~dp0server\index.js"
if "%ERRORLEVEL%"=="42" (
    echo.
    echo [INFO] Update applied. Reloading ExamForge Studio server...
    timeout /t 1 /nobreak >nul
    set "OPEN_BROWSER=0"
    goto :run_server
)
if errorlevel 1 (
    echo.
    echo [ERROR] ExamForge Studio exited with an error. See log above.
    pause
)
endlocal
