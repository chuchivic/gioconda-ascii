@echo off
rem Abre la Gioconda animada (su mano se despega del cuadro y levanta el corazon).
rem   abrir_gioconda.cmd        -> version a color (gioconda_color_anim.html)
rem   abrir_gioconda.cmd ambar  -> version en ambar (gioconda_anim.html)
rem   abrir_gioconda.cmd mano   -> la mano pintada que respira (gioconda_mano.html)
if /i "%~1"=="ambar" (
  start "" "%~dp0gioconda_anim.html"
) else if /i "%~1"=="mano" (
  start "" "%~dp0gioconda_mano.html"
) else (
  start "" "%~dp0gioconda_color_anim.html"
)
