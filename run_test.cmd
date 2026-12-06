@echo off
rem Simula el reproductor a color en Node y lo compara con el fotograma esperado
cd /d "%~dp0"
"C:\Program Files\nodejs\node.exe" "C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\test_color.js" %* > test_log.txt 2>&1
echo %DATE% %TIME% fin (errorlevel %ERRORLEVEL%) >> test_log.txt
