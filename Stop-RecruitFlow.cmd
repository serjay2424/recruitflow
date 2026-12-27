@echo off
setlocal
cd /d "%~dp0"
node scripts\demo.mjs down
if errorlevel 1 (
  echo Check Node.js 24, Docker Desktop and the output above.
  pause
  exit /b 1
)
echo RecruitFlow stopped.
pause
