@echo off
rem Makes the Cast Helper start automatically when you sign in to Windows,
rem and starts it now.
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
> "%STARTUP%\CastHelper.cmd" echo @echo off
>> "%STARTUP%\CastHelper.cmd" echo start "" powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0CastHelper.ps1"
call "%~dp0start-cast-helper.cmd"
echo Cast Helper installed to start with Windows, and started.
echo To remove it, run uninstall-startup.cmd.
pause
