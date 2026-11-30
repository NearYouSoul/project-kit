@echo off
rem Backlog.md board of this project: opens in the browser. Close this window to stop it.
chcp 65001 >nul
cd /d "%~dp0"
node context\scripts\board.mjs
if errorlevel 1 pause
