@echo off
cd /d "%~dp0"
echo === Installing Python packages ===
py -m venv .venv || goto :fail
.venv\Scripts\python -m pip install -r requirements.txt || goto :fail
echo === Downloading the model Gemma 3 4B (about 2.5 GB, only once) ===
if not exist models\gemma.gguf (
  curl -L --fail -o models\gemma.part https://huggingface.co/ggml-org/gemma-3-4b-it-GGUF/resolve/main/gemma-3-4b-it-Q4_K_M.gguf || goto :fail
  ren models\gemma.part gemma.gguf
)
copy /y models\gemma.gguf models\model.gguf >nul
>models\active.txt echo Gemma 3 4B
echo === Downloading voice models (about 0.6 GB, only once) ===
.venv\Scripts\python -c "from huggingface_hub import snapshot_download as d; d('Systran/faster-whisper-small', local_dir='models/stt-en'); d('rahulmandal11/bhashascribe-whisper-small-ct2', local_dir='models/stt-ta')" || echo Voice models failed to download. KALVI still works without voice input; run setup.bat again later.
echo.
echo Setup finished. Now double-click start.bat
pause
exit /b
:fail
echo.
echo Setup stopped. Take a screenshot of this window and send it.
pause
