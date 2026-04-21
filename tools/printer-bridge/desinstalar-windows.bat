@echo off
chcp 65001 >nul
title WFoods Printer Bridge — Desinstalador

echo.
echo  Removendo WFoods Printer Bridge...
echo.

:: Parar o processo Node.js do bridge (pelo arquivo de log em uso)
taskkill /F /IM node.exe >nul 2>&1

:: Remover do inicio automatico
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
if exist "%STARTUP%\WFoods Printer Bridge.vbs" (
    del "%STARTUP%\WFoods Printer Bridge.vbs" >nul 2>&1
    echo  [OK] Removido do inicio automatico.
) else (
    echo  [INFO] Nao estava no inicio automatico.
)

echo.
echo  Bridge removido. O Node.js nao foi desinstalado.
echo.
pause
