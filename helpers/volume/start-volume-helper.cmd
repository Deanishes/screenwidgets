@echo off
rem Starts the Volume Helper in the background (no window).
start "" powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0VolumeHelper.ps1"
