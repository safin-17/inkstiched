@echo off
cd /d "%~dp0"
if exist "release\win-unpacked\Inkstiched.exe" (
  start "" "release\win-unpacked\Inkstiched.exe"
  exit /b 0
)
if exist "release\win-unpacked\Note 3 Studio.exe" (
  start "" "release\win-unpacked\Note 3 Studio.exe"
  exit /b 0
)
if exist "D:\Software setup\Node.js\node.exe" (
  set "PATH=D:\Software setup\Node.js;%PATH%"
)
set NOTE3_USE_DIST=1
if not exist "dist\index.html" (
  call npm run build
)
if not exist "dist-electron\main.cjs" (
  call npm run build:electron
)
start "" "node_modules\electron\dist\electron.exe" .
