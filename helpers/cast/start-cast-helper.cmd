@echo off
rem Starts the Cast Helper in the background (no window).
start "" powershell.exe -NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0CastHelper.ps1"
