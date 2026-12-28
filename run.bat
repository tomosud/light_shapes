@echo off
cd /d "%~dp0"
start "" http://127.0.0.1:8786/
python server.py 8786
if errorlevel 1 pause
