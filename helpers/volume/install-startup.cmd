@echo off
rem Makes the Volume Helper start automatically when you sign in to Windows,
rem and starts it now.
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
> "%STARTUP%\VolumeHelper.cmd" echo @echo off
>> "%STARTUP%\VolumeHelper.cmd" echo start "" powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0VolumeHelper.ps1"
call "%~dp0start-volume-helper.cmd"
echo Volume Helper installed to start with Windows, and started.
echo To remove it, run uninstall-startup.cmd.
pause
