@echo off
rem Genera gioconda_anim.html (lanzado en segundo plano)
cd /d "%~dp0"
echo %DATE% %TIME% inicio > gen_log.txt
"C:\Program Files\nodejs\node.exe" "C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\gen_anim.js" --frames 72 --fps 24 >> gen_log.txt 2>&1
echo %DATE% %TIME% fin (errorlevel %ERRORLEVEL%) >> gen_log.txt
