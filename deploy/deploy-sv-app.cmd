@echo off
rem Double-click to open the NSS deployment menu. Windows asks to run it as Administrator.
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy-sv-app.ps1"
