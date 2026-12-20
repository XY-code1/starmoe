@echo off
chcp 65001 >nul
title 星次元 · AI 电商智能体驾驶舱
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  [提示] 未检测到 Node.js，请先安装 Node.js 22 或更高版本： https://nodejs.org/
  echo.
  pause
  exit /b 1
)

echo.
echo  ==============================================
echo    星次元 · AI 电商智能体驾驶舱  一键启动
echo  ==============================================
echo.
node scripts\start.mjs
if errorlevel 1 (
  echo.
  echo  启动过程中出现问题，请查看上方日志。
  pause
)
