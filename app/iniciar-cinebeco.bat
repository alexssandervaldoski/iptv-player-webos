@echo off
setlocal
pushd "%~dp0"
if not exist "dist-pc\index.html" (
    call npm.cmd run build:pc
    if errorlevel 1 (
        pause
        exit /b 1
    )
)
node.exe servidor.mjs
if errorlevel 1 pause
popd
