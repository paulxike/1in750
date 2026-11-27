@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 没有找到 Node.js，请先安装：https://nodejs.org/
  pause
  exit /b 1
)
start "750分之1 服务器" /min cmd /c "node server.js"
timeout /t 2 /nobreak >nul
start "" http://localhost:750/
echo 已启动：http://localhost:750/   （关闭标题为「750分之1 服务器」的窗口即可停止）
