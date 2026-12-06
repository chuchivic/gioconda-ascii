@echo off
rem Pasada completa: revisa los fotogramas clave de la animacion a color.
rem Para cada fotograma regenera el volcado del modelo (--pose --at N) y lo
rem compara con lo que pinta el reproductor HTML (test_color.js N).
cd /d "%~dp0"
set N="C:\Program Files\nodejs\node.exe"
set D=C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii
echo %DATE% %TIME% pasada completa > test_log.txt
for %%f in (0 3 5 8 12 16 20 26 32 40 46 52 58 62 66 68 70 71) do (
  %N% "%D%\gen_anim.js" --pose --at %%f > nul 2>&1
  %N% "%D%\test_color.js" %%f >> test_log.txt 2>&1
)
echo %DATE% %TIME% fin (errorlevel %ERRORLEVEL%) >> test_log.txt
