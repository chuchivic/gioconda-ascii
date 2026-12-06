@echo off
rem Comprueba gioconda_mano.html sin navegador: ejecuta el JavaScript del propio
rem HTML, pinta un fotograma y lo compara celda a celda con el volcado del modelo.
rem   run_mano_test.cmd 45        -> antes regenera ese fotograma y lo compara
rem   run_mano_test.cmd --todos   -> recorre los 120 (solo prueba que se pintan)
cd /d "%~dp0"
set N="C:\Program Files\nodejs\node.exe"
set D=C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii
if not "%1"=="" if not "%1"=="--todos" %N% "%D%\gen_mano.js" --at %1 > nul 2>&1
%N% "%D%\test_mano.js" %* > mano_test_log.txt 2>&1
type mano_test_log.txt
