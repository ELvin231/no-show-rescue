@echo off
REM Run from the folder on Desktop; requires XAMPP MySQL in PATH or adjust path below
set MYSQL=C:\xampp\mysql\bin\mysql.exe
if not exist "%MYSQL%" (
  echo MySQL client not found at %MYSQL%
  pause
  exit /b 1
)
%MYSQL% -u root < "%~dp0api\schema.sql"
%MYSQL% -u root < "%~dp0api\seed_admin.sql"
start "" "dashboard.html"
