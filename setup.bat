@echo off
setlocal EnableDelayedExpansion
cd /d "%~dp0"
title ExamForge Studio - One-Click Setup
echo ==========================================================
echo   ExamForge Studio - Windows One-Click Setup ^& Launch
echo ==========================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [1/4] Node.js not found. Trying winget install OpenJS.NodeJS.LTS ...
    where winget >nul 2>nul
    if errorlevel 1 (
        echo [ERROR] Please install Node.js LTS from https://nodejs.org/ then re-run setup.bat.
        pause
        exit /b 1
    )
    winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    if errorlevel 1 (
        echo [ERROR] Automatic Node.js install failed. Install manually from https://nodejs.org/
        pause
        exit /b 1
    )
    echo [INFO] Node.js installed. Please close this window and double-click setup.bat again.
    pause
    exit /b 0
)
for /f "delims=" %%v in ('node -v') do set "NODE_VER=%%v"
echo [1/4] Node.js detected: !NODE_VER!

echo.
echo [2/4] Installing dependencies and building frontend (first run ~30s)...
if not exist "server\node_modules" (
    call npm --prefix server install --no-audit --no-fund
    if errorlevel 1 (
        echo [ERROR] server npm install failed.
        pause
        exit /b 1
    )
) else (
    echo       server dependencies OK.
)

if not exist "client\node_modules" (
    call npm --prefix client install --no-audit --no-fund
    if errorlevel 1 (
        echo [ERROR] client npm install failed.
        pause
        exit /b 1
    )
) else (
    echo       client dependencies OK.
)

if not exist "client\dist\index.html" (
    echo       Building client production bundle...
    call npm --prefix client run build
    if errorlevel 1 (
        echo [ERROR] client build failed.
        pause
        exit /b 1
    )
) else (
    echo       client\dist already built.
)

echo.
echo [3/4] Checking local C99 compiler...
set "HAS_CC=0"
where gcc >nul 2>nul && set "HAS_CC=1"
where clang >nul 2>nul && set "HAS_CC=1"
if exist "tools\zig\zig.exe" set "HAS_CC=1"
if exist ".c-toolchain\Lib\site-packages\ziglang\zig.exe" set "HAS_CC=1"

if "!HAS_CC!"=="1" (
    echo       C compiler ready!
) else (
    echo       No gcc/clang on PATH. Installing isolated ziglang C99 compiler...
    set "PY_CMD="
    where python >nul 2>nul && set "PY_CMD=python"
    if "!PY_CMD!"=="" (
        where py >nul 2>nul && set "PY_CMD=py -3"
    )
    if "!PY_CMD!"=="" (
        echo [WARN] Neither gcc/clang nor Python found. Math exams still work.
        echo        For C99 compilation, install Python 3 or MinGW gcc and re-run setup.bat.
    ) else (
        !PY_CMD! -m venv .c-toolchain
        if exist ".c-toolchain\Scripts\pip.exe" (
            ".c-toolchain\Scripts\pip.exe" install --quiet ziglang
            if errorlevel 1 (
                echo [WARN] ziglang install failed. Try mirror:
                echo        .c-toolchain\Scripts\pip.exe install -i https://pypi.tuna.tsinghua.edu.cn/simple ziglang
            ) else (
                echo       Built-in C99 compiler (Zig CC) installed!
            )
        )
    )
)

echo.
echo [4/4] Initializing local data directories...
if not exist "data\exams" mkdir "data\exams"
if not exist "data\attempts" mkdir "data\attempts"
if not exist "data\assets" mkdir "data\assets"
if not exist "data\mistakes.json" echo []> "data\mistakes.json"

echo.
echo Setup complete! Launching ExamForge Studio...
call "%~dp0start.bat"
endlocal
