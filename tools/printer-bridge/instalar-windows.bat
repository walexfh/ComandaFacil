@echo off
chcp 65001 >nul
title WFoods Printer Bridge — Instalador

echo.
echo  ╔══════════════════════════════════════════╗
echo  ║   WFoods ComandaFácil - Printer Bridge   ║
echo  ║            Instalador Windows            ║
echo  ╚══════════════════════════════════════════╝
echo.

:: ── Verificar config.json ────────────────────────────────────────────────────
if not exist "%~dp0config.json" (
    echo  [ERRO] config.json nao encontrado nesta pasta.
    echo.
    echo  1. No painel Admin -^> Impressoras, clique em "Baixar config.json"
    echo  2. Preencha os campos "email" e "password" com suas credenciais de admin
    echo  3. Salve o arquivo nesta mesma pasta ^(ao lado do instalar-windows.bat^)
    echo  4. Execute este instalador novamente
    echo.
    pause
    exit /b 1
)
echo  [OK] config.json encontrado.

:: ── Verificar Node.js ─────────────────────────────────────────────────────────
node --version >nul 2>&1
if errorlevel 1 (
    echo.
    echo  [ERRO] Node.js nao esta instalado.
    echo         Abrindo nodejs.org para download...
    echo         Instale a versao LTS e execute este instalador novamente.
    echo.
    start https://nodejs.org/en/download
    pause
    exit /b 1
)
for /f %%v in ('node --version') do set NODE_VER=%%v
echo  [OK] Node.js %NODE_VER% encontrado.

:: ── Instalar dependencias ─────────────────────────────────────────────────────
echo.
echo  Instalando dependencias (pode demorar alguns segundos)...
cd /d "%~dp0"
call npm install --silent 2>nul
if errorlevel 1 (
    echo  [ERRO] Falha ao instalar dependencias. Verifique sua conexao.
    pause
    exit /b 1
)
echo  [OK] Dependencias instaladas.

:: ── Parar instancia anterior se existir ─────────────────────────────────────
taskkill /F /FI "WINDOWTITLE eq WFoodsBridge" >nul 2>&1

:: ── Adicionar ao inicio automatico do Windows ────────────────────────────────
echo.
echo  Configurando inicializacao automatica com o Windows...
set "STARTUP=%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup"
copy /Y "%~dp0iniciar.vbs" "%STARTUP%\WFoods Printer Bridge.vbs" >nul 2>&1
if errorlevel 1 (
    echo  [AVISO] Nao foi possivel adicionar ao inicio automatico.
    echo          Adicione manualmente: copie "iniciar.vbs" para a pasta Startup do Windows.
) else (
    echo  [OK] Adicionado ao inicio automatico do Windows.
)

:: ── Iniciar imediatamente ─────────────────────────────────────────────────────
echo.
echo  Iniciando o bridge agora...
start "" wscript.exe "%~dp0iniciar.vbs"
timeout /t 3 /nobreak >nul

:: ── Conclusão ─────────────────────────────────────────────────────────────────
echo.
echo  ════════════════════════════════════════════════════
echo   Instalacao concluida com sucesso!
echo.
echo   O bridge esta rodando em segundo plano.
echo   Iniciara automaticamente toda vez que o Windows ligar.
echo.
echo   Logs:  %~dp0logs\bridge.log
echo   Parar: execute desinstalar-windows.bat
echo  ════════════════════════════════════════════════════
echo.
pause
