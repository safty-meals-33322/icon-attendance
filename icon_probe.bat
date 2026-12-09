@echo off
chcp 65001 >nul
set PYTHONIOENCODING=utf-8
cd /d "%~dp0"
set "PY=C:\Users\Dell\AppData\Local\Python\pythoncore-3.15-64\python.exe"
if not exist "%PY%" set "PY=python"
echo ICON device probe - read only
echo.
"%PY%" -c "import zk" 2>nul || "%PY%" -m pip install pyzk
set "U=https://safty-meals-33322.github.io/icon-attendance/icon_zk_probe.py"
where curl >nul 2>nul
if %errorlevel%==0 (
  curl -sS -L -o "%TEMP%\icon_zk_probe.py" "%U%"
) else (
  powershell -NoProfile -Command "Invoke-WebRequest -UseBasicParsing -Uri %U% -OutFile %TEMP%\icon_zk_probe.py"
)
"%PY%" "%TEMP%\icon_zk_probe.py"
echo.
pause
