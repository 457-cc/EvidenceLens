@echo off
setlocal EnableExtensions
cd /d "%~dp0"

set "PY="
if defined DSH_EVIDENCE_LENS_PYTHON set "PY=%DSH_EVIDENCE_LENS_PYTHON%"

rem Prefer DeepSeek Harness Desktop's bundled Python: it usually already includes pypdf.
if not defined PY if exist "%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe" set "PY=%USERPROFILE%\.dsh\dsh-runtimes\dsh-primary-runtime\dependencies\python\python.exe"

if not defined PY (
  for /f "delims=" %%I in ('where python 2^>nul') do if not defined PY set "PY=%%I"
)
if not defined PY (
  for /f "delims=" %%I in ('where py 2^>nul') do if not defined PY set "PY=%%I"
)

if not defined PY (
  echo [EvidenceLens] Python 3.10+ was not found.
  echo Install Python from https://www.python.org/downloads/ and run this script again.
  echo Or set DSH_EVIDENCE_LENS_PYTHON to your Python executable path.
  if /i not "%~1"=="--no-pause" pause
  exit /b 1
)

echo [EvidenceLens] Using Python: %PY%
"%PY%" -c "import pypdf, pptx, docx" >nul 2>nul
if errorlevel 1 (
  echo [EvidenceLens] Installing dependencies pypdf, python-pptx and python-docx...
  "%PY%" -m pip install -r requirements.txt
  if errorlevel 1 (
    echo [EvidenceLens] Failed to install dependencies. Check network/pip, then retry.
    if /i not "%~1"=="--no-pause" pause
    exit /b 1
  )
)
"%PY%" -c "import pypdf,pptx,docx,sys; print('[EvidenceLens] Python + pypdf + python-pptx + python-docx ready:', sys.executable)"
if errorlevel 1 (
  echo [EvidenceLens] Dependency import check failed.
  if /i not "%~1"=="--no-pause" pause
  exit /b 1
)

echo.
echo ============================================================
echo  Almost done. One manual step in DeepSeek Harness:
echo  1. Open DeepSeek Harness Desktop.
echo  2. Go to Plugins and choose Add plugin.
echo  3. Select this unzipped folder:
echo     %CD%
echo  4. Start a new session. EvidenceLens tools should appear.
echo.
echo  No Python path editing is needed in normal installations.
echo ============================================================
echo.
if /i not "%~1"=="--no-pause" pause
endlocal
exit /b 0
