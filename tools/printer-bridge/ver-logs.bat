@echo off
if exist "%~dp0logs\bridge.log" (
    start notepad "%~dp0logs\bridge.log"
) else (
    echo Nenhum log encontrado. O bridge ainda nao foi iniciado.
    pause
)
