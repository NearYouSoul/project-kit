@echo off
rem Project settings panel: opens in the browser.
chcp 65001 >nul
cd /d "%~dp0"
node context\scripts\settings.mjs
if errorlevel 1 pause
