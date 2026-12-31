@echo off
cd /d "%~dp0"
set KALVI_LLM_PORT=8089
where llama-server >nul 2>nul || (echo llama-server not found. Run: winget install llama.cpp  then restart the laptop. & pause & exit /b)
if not exist models\model.gguf (echo Model missing. Run setup.bat first. & pause & exit /b)
netstat -ano | findstr ":8000 " | findstr LISTENING >nul && (echo KALVI is already running. Close all KALVI windows first, then try again. & pause & exit /b)
echo.
echo ===== PHONE TEST =====
echo Connect your phone to the SAME Wi-Fi as this laptop.
echo On the phone open Chrome and type http://  then the IPv4 address below  then :8000
echo Example: http://192.168.1.5:8000
echo If Windows asks about the firewall, choose Allow on private networks.
echo.
ipconfig | findstr /C:"IPv4"
echo.
start "KALVI model - keep open" cmd /k llama-server -m models\model.gguf --host 127.0.0.1 --port 8089 -c 4096 --jinja
.venv\Scripts\python -m uvicorn app:app --app-dir backend --host 0.0.0.0 --port 8000
pause
