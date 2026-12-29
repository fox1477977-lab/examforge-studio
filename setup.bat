@echo off
chcp 65001 >nul
setlocal EnableDelayedExpansion
cd /d "%~dp0"

echo ========================================================
echo   ExamForge Studio - Windows 一键配置与启动脚本
echo ========================================================
echo.

:: 1. 检查 Node.js (需要 >= 18)
where node >nul 2>nul
if errorlevel 1 (
    echo [1/4] 未检测到 Node.js，正在尝试通过 winget 自动安装 Node.js LTS...
    where winget >nul 2>nul
    if errorlevel 1 (
        echo [错误] 系统未安装 winget，请先手动安装 Node.js LTS：
        echo        https://nodejs.org/
        echo 安装完成后重新双击本脚本即可。
        pause
        exit /b 1
    )
    winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    if errorlevel 1 (
        echo [错误] 自动安装 Node.js 失败，请手动访问 https://nodejs.org/ 安装后重试。
        pause
        exit /b 1
    )
    echo [提示] Node.js 已安装完成。请关闭本窗口后重新双击 setup.bat 以刷新环境变量。
    pause
    exit /b 0
)

for /f "delims=" %%v in ('node -v') do set NODE_VER=%%v
echo [1/4] 已检测到 Node.js: !NODE_VER!

:: 2. 安装后端与前端依赖并构建前端
echo.
echo [2/4] 正在安装服务端与前端依赖（首次约需 20~60 秒）...
if not exist "server\node_modules" (
    call npm --prefix server install --no-audit --no-fund
    if errorlevel 1 (
        echo [错误] server 依赖安装失败，请检查网络连接后重试。
        pause
        exit /b 1
    )
) else (
    echo       server 依赖已就绪，跳过。
)

if not exist "client\node_modules" (
    call npm --prefix client install --no-audit --no-fund
    if errorlevel 1 (
        echo [错误] client 依赖安装失败，请检查网络连接后重试。
        pause
        exit /b 1
    )
) else (
    echo       client 依赖已就绪，跳过。
)

if not exist "client\dist\index.html" (
    echo       正在构建前端静态页面...
    call npm --prefix client run build
    if errorlevel 1 (
        echo [错误] 前端构建失败。
        pause
        exit /b 1
    )
) else (
    echo       前端构建产物已存在，跳过。
)

:: 3. 检测或安装本地 C99 编译器
echo.
echo [3/4] 正在检测本地 C 语言编译环境...
set HAS_CC=0
where gcc >nul 2>nul && set HAS_CC=1
where clang >nul 2>nul && set HAS_CC=1
if exist ".c-toolchain\Lib\site-packages\ziglang\zig.exe" set HAS_CC=1

if "!HAS_CC!"=="1" (
    echo       已检测到可用的 C 语言编译器！
) else (
    echo       未检测到系统 gcc/clang，正在尝试通过 Python 安装项目内置 C99 编译器 (ziglang)...
    set PY_CMD=
    where python >nul 2>nul && set PY_CMD=python
    if "!PY_CMD!"=="" (
        where py >nul 2>nul && set PY_CMD=py -3
    )
    if "!PY_CMD!"=="" (
        echo [警告] 未检测到 gcc/clang 或 Python，暂无法自动配置内置 C 编译器。
        echo        数学考试功能可正常使用；如需 C 语言本地编译，请任选其一安装后重跑本脚本：
        echo        - 安装 Python 3 (https://www.python.org/downloads/) 后重跑 setup.bat
        echo        - 或安装 MinGW-w64 / MSYS2 / LLVM (gcc 或 clang 加入 PATH)
    ) else (
        echo       使用 !PY_CMD! 创建隔离工具链 .c-toolchain 并安装 ziglang...
        !PY_CMD! -m venv .c-toolchain
        if exist ".c-toolchain\Scripts\pip.exe" (
            ".c-toolchain\Scripts\pip.exe" install --quiet ziglang
            if errorlevel 1 (
                echo [警告] ziglang 安装失败，可尝试更换 pip 镜像源后重试：
                echo        .c-toolchain\Scripts\pip.exe install -i https://pypi.tuna.tsinghua.edu.cn/simple ziglang
            ) else (
                echo       内置 C99 编译器 (Zig CC / Clang) 安装成功！
            )
        )
    )
)

:: 4. 初始化本地数据目录与空错题本
echo.
echo [4/4] 正在初始化本地数据目录...
if not exist "data\exams" mkdir "data\exams"
if not exist "data\attempts" mkdir "data\attempts"
if not exist "data\assets" mkdir "data\assets"
if not exist "data\mistakes.json" echo []> "data\mistakes.json"

echo.
echo ========================================================
echo   配置完成！即将启动 ExamForge Studio (http://localhost:3456)
echo   首次使用请点击网页右上角「配置 DeepSeek API」填入你自己的 Key
echo ========================================================
echo.
start "" http://localhost:3456
node server/index.js
pause
