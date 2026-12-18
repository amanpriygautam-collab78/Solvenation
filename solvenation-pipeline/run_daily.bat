@echo off
cd /d "%~dp0"
if not exist "logs" mkdir "logs"
".venv\Scripts\python.exe" run_daily.py >> "logs\daily_%DATE:~-4%-%DATE:~4,2%-%DATE:~7,2%.log" 2>&1
