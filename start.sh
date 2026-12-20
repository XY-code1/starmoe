#!/usr/bin/env bash
# 星次元 · 一键启动（macOS / Linux）
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "未检测到 Node.js，请先安装 Node.js 22 或更高版本： https://nodejs.org/"
  exit 1
fi
node scripts/start.mjs "$@"
