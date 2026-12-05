@echo off
rem Stops the Volume Helper and removes it from Windows startup.
del "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\VolumeHelper.cmd" 2>nul
powershell.exe -NoProfile -Command "Get-CimInstance Win32_Process -Filter \"Name='powershell.exe'\" | Where-Object { $_.CommandLine -like '*VolumeHelper.ps1*' } | ForEach-Object { Stop-Process -Id $_.ProcessId }"
echo Volume Helper stopped and removed from startup.
pause
