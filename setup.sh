#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "========================================================"
echo "  ExamForge Studio - macOS / Linux 一键配置与启动脚本"
echo "========================================================"
echo ""

# 1. Check Node.js
if ! command -v node >/dev/null 2>&1; then
  echo "[错误] 未检测到 Node.js (需要 >= 18)，请先安装：https://nodejs.org/"
  exit 1
fi
echo "[1/4] 已检测到 Node.js: $(node -v)"

# 2. Install & build
echo "[2/4] 正在安装依赖并构建前端..."
[ -d server/node_modules ] || npm --prefix server install --no-audit --no-fund
[ -d client/node_modules ] || npm --prefix client install --no-audit --no-fund
[ -f client/dist/index.html ] || npm --prefix client run build

# 3. Check C compiler
echo "[3/4] 正在检测 C 语言编译器..."
if command -v gcc >/dev/null 2>&1 || command -v clang >/dev/null 2>&1; then
  echo "      已检测到系统 C 编译器！"
elif [ -x ".c-toolchain/bin/python" ] && .c-toolchain/bin/python -m ziglang cc --version >/dev/null 2>&1; then
  echo "      已检测到内置 Zig CC 编译器！"
elif command -v python3 >/dev/null 2>&1; then
  echo "      未检测到 gcc/clang，正在通过 python3 安装隔离 ziglang 编译器..."
  python3 -m venv .c-toolchain
  .c-toolchain/bin/pip install --quiet ziglang || echo "[警告] ziglang 安装失败，请手动安装 gcc/clang"
else
  echo "[警告] 未检测到 gcc/clang 或 python3；macOS 可运行 xcode-select --install，Linux 可安装 gcc。"
fi

# 4. Init data dirs
echo "[4/4] 初始化本地数据目录..."
mkdir -p data/exams data/attempts data/assets
[ -f data/mistakes.json ] || echo "[]" > data/mistakes.json

echo ""
echo "启动中：http://localhost:3456"
echo "首次使用请点击网页右上角「配置 DeepSeek API」填入自己的 Key。"
export EXAMFORGE_MANAGED_RESTART=1
while true; do
  set +e
  node server/index.js
  EXIT_CODE=$?
  set -e
  if [ "$EXIT_CODE" -eq 42 ]; then
    echo ""
    echo "[INFO] 更新已应用，正在重启 ExamForge Studio 服务..."
    export OPEN_BROWSER=0
    sleep 1
    continue
  fi
  exit "$EXIT_CODE"
done
