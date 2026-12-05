@echo off
cd /d "%~dp0"
echo.
echo  請先關掉伺服器視窗，再清空帳號。
echo  畫面上輸入 RESET 才會刪除帳號與評測紀錄。題目會保留。
echo.
ResetAccounts.exe
echo.
pause
