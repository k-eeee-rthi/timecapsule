@echo off
powershell -Command "$WshShell = New-Object -ComObject WScript.Shell; $Shortcut = $WshShell.CreateShortcut(\"$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Startup\TimeWidget.lnk\"); $Shortcut.TargetPath = \"wscript.exe\"; $Shortcut.Arguments = \"`\"%~dp0launch-silent.vbs`\"\"; $Shortcut.WorkingDirectory = \"%~dp0\"; $Shortcut.Save()"
echo Startup shortcut enabled successfully!
echo The widget will now open automatically when you turn on your laptop.
pause
