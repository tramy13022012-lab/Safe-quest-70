@echo off
chcp 65001 >nul
cd /d "%~dp0"
setlocal EnableDelayedExpansion
set "PORT=8787"
echo ============================================
echo   SAFE QUEST 70 - May chu local (Node.js)
echo   Thu muc: %CD%
echo   Mo trinh duyet tai: http://192.168.1.6:%PORT%/login
echo   Dang nhap lan dau: admin / Admin@123
echo   Nhan Ctrl+C de dung server
echo ============================================
if not exist "server.js" (
    echo [LOI] Khong tim thay server.js trong cung thu muc.
    echo Hay giai nen ca thu muc safe-quest-70 roi chay lai file nay o do.
    pause
    exit /b 1
)
if /I "%PROCESSOR_ARCHITECTURE%"=="AMD64" goto arch_ok
if /I "%PROCESSOR_ARCHITEW6432%"=="AMD64" goto arch_ok
echo [LOI] File nay can Windows 64-bit (x64) de chay Node.js portable.
pause
exit /b 1
:arch_ok
set "NODE_EXE="
if exist "%~dp0_tools\node\node.exe" set "NODE_EXE=%~dp0_tools\node\node.exe"
if not defined NODE_EXE if exist "%ProgramFiles%\nodejs\node.exe" set "NODE_EXE=%ProgramFiles%\nodejs\node.exe"
if not defined NODE_EXE if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" set "NODE_EXE=%LOCALAPPDATA%\Programs\nodejs\node.exe"
if not defined NODE_EXE (
    for /f "delims=" %%I in ('where node 2^>nul') do if not defined NODE_EXE set "NODE_EXE=%%I"
)
if not defined NODE_EXE (
    echo Lan dau chay tren may nay: dang tai Node.js portable tu nodejs.org ^(can Internet^)...
    powershell -NoProfile -ExecutionPolicy Bypass -Command "[Net.ServicePointManager]::SecurityProtocol=[Net.SecurityProtocolType]::Tls12; $ErrorActionPreference='Stop'; $zip='_tools\node-v22.14.0-win-x64.zip'; Invoke-WebRequest -Uri 'https://nodejs.org/dist/v22.14.0/node-v22.14.0-win-x64.zip' -OutFile $zip -UseBasicParsing; Expand-Archive -LiteralPath $zip -DestinationPath '_tools\node-tmp' -Force; $inner=(Get-ChildItem '_tools\node-tmp' -Directory | Select-Object -First 1).FullName; New-Item -ItemType Directory -Path '_tools\node' -Force | Out-Null; Copy-Item (Join-Path $inner '*') '_tools\node' -Recurse -Force; Remove-Item $zip -Force; Remove-Item '_tools\node-tmp' -Recurse -Force"
    if errorlevel 1 (
        echo [LOI] Tai Node.js that bai. Hay kiem tra ket noi Internet roi chay lai.
        pause
        exit /b 1
    )
    if exist "%~dp0_tools\node\node.exe" set "NODE_EXE=%~dp0_tools\node\node.exe"
)
if not defined NODE_EXE (
    echo [LOI] Van khong tim thay Node.js sau khi tai portable.
    echo Hay cai Node.js 22 tu https://nodejs.org va chay lai.
    pause
    exit /b 1
)
echo Dung Node.js tai: %NODE_EXE%
for /f "tokens=1 delims=v." %%I in ('"%NODE_EXE%" --version') do set "NODE_MAJOR=%%I"
if defined NODE_MAJOR (
    if %NODE_MAJOR% LSS 18 echo [CANH BAO] Node.js dang dung la ban %NODE_MAJOR%, khuyen dung Node 22 de tranh loi thu vien.
)
set "NEED_INSTALL=0"
if not exist "node_modules\express\package.json" set "NEED_INSTALL=1"
"%NODE_EXE%" -e "require('better-sqlite3')" >nul 2>nul
if errorlevel 1 set "NEED_INSTALL=1"
if "%NEED_INSTALL%"=="1" (
    echo Lan dau chay nen can cai thu vien ^(node_modules^)... co the mat vai phut, can Internet.
    for %%I in ("!NODE_EXE!") do set "NODE_DIR=%%~dpI"
    call "!NODE_DIR!npm.cmd" install
    if errorlevel 1 (
        echo [LOI] Cai dat thu vien that bai. Kiem tra ket noi Internet roi chay lai.
        pause
        exit /b 1
    )
)
netstat -ano | findstr ":%PORT%" | findstr "LISTENING" >nul
if not errorlevel 1 (
    echo [LOI] Cong %PORT% dang duoc dung boi chuong trinh khac.
    echo Hay tat ung dung do hoac sua bien PORT o dau file start_local.bat roi chay lai.
    pause
    exit /b 1
)
start "" /min cmd /c "timeout /t 3 /nobreak >nul & start http://127.0.0.1:%PORT%/login"
echo Dang chay server... Trinh duyet se tu mo sau vai giay.
"%NODE_EXE%" server.js
echo.
echo Server da dung.
pause
