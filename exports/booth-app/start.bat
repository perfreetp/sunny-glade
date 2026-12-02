@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo ==============================================
echo   同人展摊位申请页 - 本地服务启动中...
echo   启动后请用浏览器访问 http://127.0.0.1:8080
echo ==============================================
where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未检测到 Node.js，请先安装 Node.js 16 或更高版本: https://nodejs.org/
  pause
  exit /b 1
)
node server.js
pause
