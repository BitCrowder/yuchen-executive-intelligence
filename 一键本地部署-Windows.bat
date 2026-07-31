@echo off
setlocal enabledelayedexpansion
chcp 65001 >nul

title 昱辰精密经营智能驾驶舱 - Windows 一键本地部署

set "PROJECT_ROOT=%~dp0"
set "BACKEND_DIR=%PROJECT_ROOT%app\backend"
set "FRONTEND_DIR=%PROJECT_ROOT%app\frontend"
set "RUNTIME_DIR=%PROJECT_ROOT%.local-runtime"
set "LOG_DIR=%RUNTIME_DIR%\logs"
set "DATA_DIR=%PROJECT_ROOT%data"
set "BACKEND_HOST=127.0.0.1"
set "BACKEND_PORT=8000"
set "FRONTEND_PORT=5173"
set "LOGIN_USERNAME=demo_owner"
set "LOGIN_PASSWORD=demo-password-change-me"

for %%I in ("%PROJECT_ROOT%..") do set "WORKSPACE_DIR=%%~fI"
set "REPORTS_DIR=%WORKSPACE_DIR%\demo_reports"

echo.
echo ============================================================
echo  昱辰精密经营智能驾驶舱 - Windows 一键本地部署
echo ============================================================
echo  项目目录：%PROJECT_ROOT%
echo  报表目录：%REPORTS_DIR%
echo  后端端口：%BACKEND_PORT%
echo  前端端口：%FRONTEND_PORT%
echo ============================================================
echo.

if not exist "%BACKEND_DIR%\app\main.py" (
  echo [错误] 未找到后端入口：%BACKEND_DIR%\app\main.py
  echo 请确认本脚本位于“经营智能驾驶舱项目”根目录。
  pause
  exit /b 1
)

if not exist "%FRONTEND_DIR%\package.json" (
  echo [错误] 未找到前端配置：%FRONTEND_DIR%\package.json
  echo 请确认项目文件完整。
  pause
  exit /b 1
)

call :detect_python
if errorlevel 1 goto failed

call :check_node
if errorlevel 1 goto failed

call :ensure_dirs
if errorlevel 1 goto failed

call :stop_port %BACKEND_PORT%
call :stop_port %FRONTEND_PORT%

call :write_env
if errorlevel 1 goto failed

call :install_backend
if errorlevel 1 goto failed

call :install_frontend
if errorlevel 1 goto failed

call :write_start_scripts
if errorlevel 1 goto failed

echo.
echo [启动] 正在启动后端服务...
start "昱辰经营驾驶舱-后端" /min "%RUNTIME_DIR%\start-backend.cmd"

echo [启动] 正在启动前端服务...
start "昱辰经营驾驶舱-前端" /min "%RUNTIME_DIR%\start-frontend.cmd"

echo.
echo [检查] 等待后端健康检查...
call :wait_http "http://%BACKEND_HOST%:%BACKEND_PORT%/api/health" 45
if errorlevel 1 (
  echo [错误] 后端服务未正常启动，请查看日志：
  echo   %LOG_DIR%\backend.log
  goto failed
)

echo [检查] 等待前端页面启动...
call :wait_http "http://%BACKEND_HOST%:%FRONTEND_PORT%/" 45
if errorlevel 1 (
  echo [错误] 前端服务未正常启动，请查看日志：
  echo   %LOG_DIR%\frontend.log
  goto failed
)

echo.
echo ============================================================
echo  部署完成，可以开始使用
echo ============================================================
echo  访问地址：http://%BACKEND_HOST%:%FRONTEND_PORT%/
echo  登录账号：%LOGIN_USERNAME%
echo  登录密码：%LOGIN_PASSWORD%
echo  报表目录：%REPORTS_DIR%
echo.
echo  后端日志：%LOG_DIR%\backend.log
echo  前端日志：%LOG_DIR%\frontend.log
echo.
echo  如需停止服务，请运行：停止本地服务-Windows.bat
echo ============================================================
echo.
start "" "http://%BACKEND_HOST%:%FRONTEND_PORT%/"
pause
exit /b 0

:detect_python
echo [检查] Python 环境...
where py >nul 2>nul
if not errorlevel 1 (
  py -3 -c "import sys; raise SystemExit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
  if not errorlevel 1 (
    set "PYTHON_CMD=py -3"
    echo [OK] 使用 Python Launcher：py -3
    exit /b 0
  )
)

where python >nul 2>nul
if errorlevel 1 (
  echo [错误] 未找到 Python。请安装 Python 3.10+，并勾选 Add Python to PATH。
  exit /b 1
)

python -c "import sys; raise SystemExit(0 if sys.version_info >= (3,10) else 1)" >nul 2>nul
if errorlevel 1 (
  echo [错误] Python 版本过低，请安装 Python 3.10 或更高版本。
  exit /b 1
)

set "PYTHON_CMD=python"
echo [OK] 使用 Python：python
exit /b 0

:check_node
echo [检查] Node.js / npm 环境...
where node >nul 2>nul
if errorlevel 1 (
  echo [错误] 未找到 Node.js。请安装 Node.js 18+。
  exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
  echo [错误] 未找到 npm。请重新安装 Node.js 18+。
  exit /b 1
)

node -e "const major=Number(process.versions.node.split('.')[0]); process.exit(major>=18?0:1)" >nul 2>nul
if errorlevel 1 (
  echo [错误] Node.js 版本过低，请安装 Node.js 18 或更高版本。
  exit /b 1
)

echo [OK] Node.js 与 npm 可用
exit /b 0

:ensure_dirs
echo [准备] 创建运行目录...
if not exist "%RUNTIME_DIR%" mkdir "%RUNTIME_DIR%"
if not exist "%LOG_DIR%" mkdir "%LOG_DIR%"
if not exist "%DATA_DIR%" mkdir "%DATA_DIR%"
if not exist "%REPORTS_DIR%" (
  echo [提示] 未找到报表目录，正在创建：%REPORTS_DIR%
  mkdir "%REPORTS_DIR%"
)
exit /b 0

:stop_port
set "PORT=%~1"
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":%PORT%" ^| findstr "LISTENING"') do (
  if not "%%P"=="0" (
    echo [清理] 停止占用端口 %PORT% 的进程 %%P
    taskkill /PID %%P /F >nul 2>nul
  )
)
exit /b 0

:write_env
echo [配置] 写入本地环境变量...
set "BACKEND_ENV=%BACKEND_DIR%\.env"
set "FRONTEND_ENV=%FRONTEND_DIR%\.env"

(
  echo APP_ENV="development"
  echo REPORTS_DIR="%REPORTS_DIR%"
  echo APP_DB_PATH="%DATA_DIR%\app.db"
  echo APP_LOGIN_USERNAME="%LOGIN_USERNAME%"
  echo APP_LOGIN_PASSWORD="%LOGIN_PASSWORD%"
  echo CORS_ORIGINS="http://%BACKEND_HOST%:%FRONTEND_PORT%,http://localhost:%FRONTEND_PORT%"
) > "%BACKEND_ENV%"

(
  echo VITE_API_BASE_URL=http://%BACKEND_HOST%:%BACKEND_PORT%/api
) > "%FRONTEND_ENV%"

echo [OK] 环境变量已写入
exit /b 0

:install_backend
echo.
echo [后端] 准备 Python 虚拟环境...
cd /d "%BACKEND_DIR%"
if not exist "%BACKEND_DIR%\.venv\Scripts\python.exe" (
  %PYTHON_CMD% -m venv .venv
  if errorlevel 1 exit /b 1
)

echo [后端] 安装 / 更新依赖...
".venv\Scripts\python.exe" -m pip install --upgrade pip setuptools wheel
if errorlevel 1 exit /b 1
".venv\Scripts\python.exe" -m pip install -r requirements.txt
if errorlevel 1 exit /b 1
echo [OK] 后端依赖完成
exit /b 0

:install_frontend
echo.
echo [前端] 安装 / 更新依赖...
cd /d "%FRONTEND_DIR%"
npm install
if errorlevel 1 exit /b 1
echo [OK] 前端依赖完成
exit /b 0

:write_start_scripts
echo [准备] 写入启动脚本...
(
  echo @echo off
  echo chcp 65001 ^>nul
  echo cd /d "%BACKEND_DIR%"
  echo echo 后端启动时间：%%date%% %%time%% ^> "%LOG_DIR%\backend.log"
  echo ".venv\Scripts\python.exe" -m uvicorn app.main:app --host %BACKEND_HOST% --port %BACKEND_PORT% ^>^> "%LOG_DIR%\backend.log" 2^>^&1
) > "%RUNTIME_DIR%\start-backend.cmd"

(
  echo @echo off
  echo chcp 65001 ^>nul
  echo cd /d "%FRONTEND_DIR%"
  echo echo 前端启动时间：%%date%% %%time%% ^> "%LOG_DIR%\frontend.log"
  echo npm run dev -- --host %BACKEND_HOST% --port %FRONTEND_PORT% ^>^> "%LOG_DIR%\frontend.log" 2^>^&1
) > "%RUNTIME_DIR%\start-frontend.cmd"
exit /b 0

:wait_http
set "URL=%~1"
set "MAX_WAIT=%~2"
set /a COUNT=0
:wait_http_loop
powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-WebRequest -UseBasicParsing -Uri '%URL%' -TimeoutSec 2; if ($r.StatusCode -ge 200 -and $r.StatusCode -lt 500) { exit 0 } else { exit 1 } } catch { exit 1 }" >nul 2>nul
if not errorlevel 1 exit /b 0
set /a COUNT+=1
if %COUNT% GEQ %MAX_WAIT% exit /b 1
timeout /t 1 /nobreak >nul
goto wait_http_loop

:failed
echo.
echo ============================================================
echo  部署未完成
echo ============================================================
echo  请优先检查：
echo  1. Python 3.10+ 是否已安装并加入 PATH
echo  2. Node.js 18+ 是否已安装
echo  3. 8000 / 5173 端口是否被安全软件拦截
echo  4. 日志文件：
echo     %LOG_DIR%\backend.log
echo     %LOG_DIR%\frontend.log
echo ============================================================
pause
exit /b 1
