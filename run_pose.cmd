@echo off
rem Revisa solo un fotograma (rapido, para ajustar la forma de la mano)
rem   run_pose.cmd [--at N]
cd /d "%~dp0"
"C:\Program Files\nodejs\node.exe" "C:\Users\chuchivic\.cline\data\workspaces\chat\gioconda-ascii\gen_anim.js" --pose %* > pose_log.txt 2>&1
echo %DATE% %TIME% fin (errorlevel %ERRORLEVEL%) >> pose_log.txt
