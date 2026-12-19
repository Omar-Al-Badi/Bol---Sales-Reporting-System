@echo off
rem Double-click to open the deployment menu. Windows asks to run it as Administrator.
rem The window stays open at the end, so any message (including one from Windows itself) can be read.
powershell.exe -NoProfile -Command "Get-ChildItem -LiteralPath '%~dp0' -Recurse | Unblock-File"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0deploy-sv-app.ps1"
echo.
echo Finished (exit code %ERRORLEVEL%). If there is a red message above, take a screenshot of it.
pause
