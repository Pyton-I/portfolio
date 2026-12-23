@echo off
chcp 65001 >nul
title Portfolio editor
cd /d "%~dp0"
if not exist node_modules call npm install
call npm run edit
pause
