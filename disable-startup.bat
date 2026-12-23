@echo off
del /f /q "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\TimeWidget.lnk"
echo Startup shortcut disabled successfully!
echo The widget will no longer launch automatically on Windows boot.
pause
