@echo off
cd /d "%~dp0"
set KALVI_LLM_PORT=8089
where llama-server >nul 2>nul || (echo llama-server not found. Run: winget install llama.cpp  then restart the laptop. & pause & exit /b)
if not exist models\model.gguf (echo Model missing. Run setup.bat first. & pause & exit /b)
netstat -ano | findstr ":8000 " | findstr LISTENING >nul && (echo An OLD KALVI is still running, so you would see the old version. Close ALL KALVI windows including the model window, then run start.bat again. & pause & exit /b)
start "KALVI model - keep open" cmd /k llama-server -m models\model.gguf --host 127.0.0.1 --port 8089 -c 4096 --jinja
start "" cmd /c "timeout /t 8 >nul & start http://127.0.0.1:8000"
.venv\Scripts\python -m uvicorn app:app --app-dir backend --host 127.0.0.1 --port 8000
pause
