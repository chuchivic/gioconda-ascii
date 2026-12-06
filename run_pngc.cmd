@echo off
rem Fotograma a COLOR (probe_pose_color.txt) -> PNG, para revisar el color
cd /d "%~dp0"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\frame2png_rgb.ps1" %* > pngc_log.txt 2>&1
echo %DATE% %TIME% fin (errorlevel %ERRORLEVEL%) >> pngc_log.txt
