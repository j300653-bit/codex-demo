@echo off
setlocal
cd /d "%~dp0"
node "%~dp0sync-and-start.mjs" %*
if errorlevel 1 pause
