@echo off
cd /d "%~dp0"
echo Starting Solvenation Local Admin on http://127.0.0.1:4100 ...
"..\solvenation-pipeline\.venv\Scripts\python.exe" app.py
