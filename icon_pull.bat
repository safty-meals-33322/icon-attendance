@echo off
chcp 65001 >nul
set PYTHONIOENCODING=utf-8
setlocal
cd /d "%~dp0"
set "PY=C:\Users\Dell\AppData\Local\Python\pythoncore-3.15-64\python.exe"
if not exist "%PY%" set "PY=python"

rem --- locate the script folder
if not exist "icon_zk_push.py" if exist "D:\ZKTeco\icon_zk_push.py" cd /d "D:\ZKTeco"
if not exist "icon_zk_push.py" if exist "%USERPROFILE%\Downloads\icon_zk_push.py" cd /d "%USERPROFILE%\Downloads"
if not exist "icon_zk_push.py" if exist "%USERPROFILE%\Desktop\icon_zk_push.py" cd /d "%USERPROFILE%\Desktop"
if not exist "icon_zk_push.py" goto noscript

findstr /C:"--diag" "icon_zk_push.py" >nul 2>&1
if errorlevel 1 goto getnew
goto check

:getnew
echo Updating icon_zk_push.py to the latest version ...
curl -s --max-time 25 -o "icon_zk_push.new" "https://safty-meals-33322.github.io/icon-attendance/icon_zk_push.py?d=%RANDOM%%RANDOM%"
if not exist "icon_zk_push.new" goto getfail
findstr /C:"--diag" "icon_zk_push.new" >nul 2>&1
if errorlevel 1 goto getfail
move /y "icon_zk_push.new" "icon_zk_push.py" >nul
echo Updated.
goto check

:getfail
if exist "icon_zk_push.new" del "icon_zk_push.new" >nul 2>&1
echo.
echo Could not update the script automatically.
echo In the app press "download script" (tanzeel el script), then run this file again.
echo.
pause
exit /b

:noscript
echo.
echo icon_zk_push.py was not found next to this file.
echo Put this file in the same folder as icon_zk_push.py and icon_zk_config.json, then run it again.
echo.
pause
exit /b

:check
if not exist "icon_zk_config.json" goto nocfg
"%PY%" -c "import pyodbc" 2>nul || "%PY%" -m pip install pyodbc
echo ==================================================
echo   ICON ZK pull  -  step 1 of 2: read-only check
echo ==================================================
echo Folder: %CD%
echo.
"%PY%" icon_zk_push.py --diag
"%PY%" -c "import re,sys;t=open('icon_zk_diag.txt',encoding='utf-8').read();u=[int(m) for m in re.findall(r'\"unknown\"\s*:\s*(\d+)',t)];print('unlinked badges: ' + (str(u) if u else 'none reported'));sys.exit(1 if (u and max(u)>0) else 0)"
if errorlevel 1 goto notclean
echo.
echo ==================================================
echo   step 2 of 2: uploading the punches now
echo ==================================================
echo.
"%PY%" icon_zk_push.py --force
echo.
echo --------------------------------------------------
echo Done. Open the app and refresh to see the numbers.
echo If anything above says "sanity", send a photo of this window.
echo --------------------------------------------------
pause
exit /b

:notclean
echo.
echo --------------------------------------------------
echo Some badges are still not linked to an employee
echo (see "unlinked badges" above). Nothing was uploaded.
echo Send a photo of this window or the file
echo icon_zk_diag.txt and we will link them first.
echo --------------------------------------------------
pause
exit /b

:nocfg
echo.
echo icon_zk_config.json was not found in: %CD%
echo In the app press "download config" (tanzeel el config), then run this file again.
echo.
pause
exit /b
