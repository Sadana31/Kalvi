@echo off
cd /d "%~dp0"
echo Close KALVI first. This runs each model on 2 lessons in English and Tamil (about 10-20 minutes).
.venv\Scripts\python compare.py
pause
