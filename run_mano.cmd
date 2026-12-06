@echo off
rem Genera gioconda_mano.html (la mano pintada que respira) y se autocomprueba.
rem Deja el resumen y la comprobacion en mano_log.txt.
cd /d "%~dp0"
echo %DATE% %TIME% inicio > mano_log.txt
"C:\Program Files\nodejs\node.exe" "C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\gen_mano.js" --check %* >> mano_log.txt 2>&1
echo %DATE% %TIME% fin (errorlevel %ERRORLEVEL%) >> mano_log.txt
