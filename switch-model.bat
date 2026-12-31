@echo off
cd /d "%~dp0"
echo.
echo  Switch the AI model
echo  -------------------
echo  1 = Gemma 3 4B  (recommended: the best results in our tests)
echo  2 = Tamil-LM 2B (weak at lessons, kept only for experiments)
echo.
set /p choice=Type 1 or 2 then press Enter: 
if "%choice%"=="2" goto tamil
if not "%choice%"=="1" exit /b
if not exist models\tamil.gguf if not exist models\gemma.gguf copy /y models\model.gguf models\tamil.gguf >nul
if not exist models\gemma.gguf (
  echo Downloading Gemma 3 4B, please wait...
  curl -L --fail -o models\gemma.part https://huggingface.co/ggml-org/gemma-3-4b-it-GGUF/resolve/main/gemma-3-4b-it-Q4_K_M.gguf || goto :fail
  ren models\gemma.part gemma.gguf
)
copy /y models\gemma.gguf models\model.gguf >nul
>models\active.txt echo Gemma 3 4B
echo Now using Gemma 3 4B. Close the KALVI windows and run start.bat again.
pause
exit /b
:tamil
if not exist models\tamil.gguf (
  echo Downloading Tamil-LM 2B, please wait...
  curl -L --fail -o models\tamil.part https://huggingface.co/Timegravity/tamil-lm-2b-gguf/resolve/main/tamil-lm-2b-instruct-Q4_K_M.gguf || goto :fail
  ren models\tamil.part tamil.gguf
)
copy /y models\tamil.gguf models\model.gguf >nul
>models\active.txt echo Tamil-LM 2B
echo Now using Tamil-LM 2B. Close the KALVI windows and run start.bat again.
pause
exit /b
:fail
echo.
echo Download failed. Send me a screenshot of this window.
pause
