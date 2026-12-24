@echo off
setlocal
title MindX VEX GO - localhost 3100
cd /d "%~dp0" || goto missing
if not exist package.json goto missing
set "PATH=%ProgramFiles%\nodejs;%PATH%"
set "URL=http://localhost:3100/"
where npm.cmd >nul 2>&1 || goto missing
node -e "const c=require('net').connect(3100,'127.0.0.1',()=>process.exit(0));c.on('error',()=>process.exit(1))"
if not errorlevel 1 (
  echo Cong 3100 dang duoc su dung. Mo localhost...
  if not defined MINDX_NO_OPEN start "" "%URL%"
  exit /b 0
)
if not exist node_modules\next\package.json (
  call npm.cmd install || goto failed
)
echo Dang khoi dong MindX tai %URL%
echo Giu cua so nay mo khi su dung. Nhan Ctrl+C de dung.
if not defined MINDX_NO_OPEN start "" /b powershell.exe -NoProfile -NonInteractive -Command "for($i=0;$i -lt 120;$i++){try{$c=[Net.Sockets.TcpClient]::new('127.0.0.1',3100);$c.Dispose();Start-Process 'http://localhost:3100/';break}catch{Start-Sleep -Seconds 1}}"
call npm.cmd run dev
if errorlevel 1 goto failed
exit /b 0
:missing
echo Kiem tra Node.js va file package.json trong cung thu muc.
:failed
echo Khong the chay MindX. Kiem tra thong bao loi phia tren.
pause
exit /b 1
