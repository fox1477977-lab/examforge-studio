@echo off
chcp 65001 >nul
setlocal
cd /d "%~dp0"
echo ==========================================
echo   ExamForge Studio - Math & C Exam System
echo ==========================================

set "NODE_BIN=node"
if exist "%~dp0tools\node\node.exe" (
  set "NODE_BIN=%~dp0tools\node\node.exe"
) else (
  where node >nul 2>nul
  if errorlevel 1 (
    echo [INFO] 未检测到 Node.js，正在跳转到 setup.bat 进行一键配置...
    call "%~dp0setup.bat"
    exit /b %ERRORLEVEL%
  )
)

if not exist "server\node_modules" (
  echo [INFO] 检测到首次运行，自动跳转到 setup.bat 进行一键配置...
  call "%~dp0setup.bat"
  exit /b %ERRORLEVEL%
)
if not exist "client\dist\index.html" (
  echo [INFO] 检测到前端尚未构建，正在自动构建...
  call "%~dp0setup.bat"
  exit /b %ERRORLEVEL%
)
if not exist "data\attempts" mkdir "data\attempts"
if not exist "data\assets" mkdir "data\assets"
if not exist "data\mistakes.json" echo []> "data\mistakes.json"

echo [INFO] Starting ExamForge Studio on http://localhost:3456
echo [INFO] 首次使用请点击网页右上角「配置 DeepSeek API」填入你自己的密钥
start "" http://localhost:3456
"%NODE_BIN%" server\index.js
pause
