@echo off
rem Fotograma de texto -> PNG (para revisar la forma de la mano)
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\frame2png.ps1" %* > png_log.txt 2>&1
echo %DATE% %TIME% fin (errorlevel %ERRORLEVEL%) >> png_log.txt
