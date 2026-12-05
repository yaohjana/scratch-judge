@echo off
setlocal
cd /d "%~dp0"

set "OUT=dist\ScratchJudge"
echo.
echo  Packaging ScratchJudge.exe and ResetAccounts.exe
echo  Output: %CD%\%OUT%
echo.

dotnet publish ScratchJudge.csproj -c Release -r win-x64 --self-contained true -o "%OUT%"
if errorlevel 1 goto :fail

dotnet publish tools\ResetAccounts\ResetAccounts.csproj -c Release -r win-x64 --self-contained true -o "%OUT%"
if errorlevel 1 goto :fail

copy /Y "packaging\start-server.bat" "%OUT%\start-server.bat" >nul
if errorlevel 1 goto :fail
copy /Y "packaging\reset-accounts.bat" "%OUT%\reset-accounts.bat" >nul
if errorlevel 1 goto :fail
copy /Y "packaging\if-windows-blocks.txt" "%OUT%\if-windows-blocks.txt" >nul
if errorlevel 1 goto :fail

powershell -NoProfile -ExecutionPolicy Bypass -File "packaging\copy-launchers.ps1" -OutDir "%OUT%"
if errorlevel 1 goto :fail

echo.
echo  Package ready: %CD%\%OUT%
echo    ScratchJudge.exe
echo    ResetAccounts.exe
echo    start-server.bat
echo    reset-accounts.bat
echo.
echo  The package does not include the current account database.
echo  After the first start, open http://127.0.0.1:8080/ on this computer.
echo.
exit /b 0

:fail
echo.
echo  Packaging failed.
echo.
exit /b 1
