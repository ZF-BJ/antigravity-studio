@echo off
chcp 65001 >nul
title Antigravity Studio Console
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   [ERROR] Node.js 18+ not found. Please install: https://nodejs.org/
  echo.
  pause
  exit /b 1
)

node cli.mjs %*
if errorlevel 1 (
  echo.
  pause
)
