@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul

title 昱辰精密经营智能驾驶舱 - Windows 停止本地服务

set "BACKEND_PORT=8000"
set "FRONTEND_PORT=5173"

echo.
echo ============================================================
echo  昱辰精密经营智能驾驶舱 - Windows 停止本地服务
echo ============================================================
echo.

call :stop_port %BACKEND_PORT%
call :stop_port %FRONTEND_PORT%

echo.
echo 本地服务已停止。如仍有窗口残留，可以直接关闭“昱辰经营驾驶舱-后端/前端”窗口。
echo.
pause
exit /b 0

:stop_port
set "PORT=%~1"
set "FOUND=0"
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":%PORT%" ^| findstr "LISTENING"') do (
  set "FOUND=1"
  echo 停止端口 %PORT% 的进程：%%P
  taskkill /PID %%P /F >nul 2>nul
)
if "%FOUND%"=="0" echo 端口 %PORT% 没有运行中的服务。
exit /b 0
