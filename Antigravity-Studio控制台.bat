@echo off
chcp 65001 >nul
title Antigravity Studio - 统一管理控制台
cd /d "%~dp0"

where node >nul 2>nul
if %errorlevel% neq 0 (
  echo.
  echo   [错误] 未检测到 Node.js 环境！
  echo   请先下载并安装 Node.js 18 或更高版本：https://nodejs.org/
  echo.
  pause
  exit /b 1
)

node cli.mjs %*
if %errorlevel% neq 0 (
  echo.
  pause
)
