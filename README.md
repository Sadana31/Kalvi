---
title: KALVI
emoji: 📚
colorFrom: teal
colorTo: blue
sdk: docker
app_port: 7860
pinned: false
---

# KALVI கல்வி: a bilingual Tamil-English AI learning companion that works offline

KALVI turns any school PDF into a personal tutor for a student in Classes 6 to 10. The student picks Tamil or
English, uploads a textbook, and gets a roadmap of topics, simple lessons, quizzes, and spoken questions and answers.
The whole thing runs on one ordinary laptop **with no internet**, so a girl in a village with no data connection can
still study.

Built for AnitaB.org India, Problem Statement 2: Accessible Learning.

---

## 1. The problem

Many rural schoolgirls in Tamil Nadu study from printed books in English-medium or mixed material, have little
internet, and often no one at home who can explain a difficult page. Girls whose schooling was interrupted fall
behind quickly and have no way to catch up on their own.

**Learner group:** rural schoolgirls, Classes 6 to 10, including girls returning after a break in education.
**Barriers addressed:** language (English text, Tamil-speaking learner), no internet, no tutor, low reading
confidence.

## 2. What KALVI does

| Feature | What the student sees |
| --- | --- |
| Language choice | At the start: Tamil or English. Can be changed any time in Settings. |
| Upload a PDF | Any textbook, including scanned or picture-only PDFs (read with OCR in Tamil and English). |
| Roadmap | The book becomes a clickable learning path of topics. In Tamil mode, English topic names are translated. |
| Lessons | Click a topic: a short lesson with "In one line", key ideas, an everyday example and "Remember". Buttons for Simpler / Normal / More detail. |
| Key points from the book | Whole sentences quoted from the book itself (translated to Tamil in Tamil mode), so students can check the lesson against the source. |
| Ask a doubt | Type or speak a question. KALVI answers only from the uploaded book and shows the pages it used. |
| Quizzes | Multiple-choice (3 questions) or written/spoken answers that are marked against the book, with the reason for any wrong answer. |
| Subjects | Books are grouped by subject (Maths, Science, Social Science, Tamil, English, Computer, Other) and students can add their own subjects. |
| Revision | The Quizzes page lists topics scored below 60% so the student knows what to revisit. |
| Completed lessons | A lesson moves here once it was opened and its quiz was answered fully correct. Each has a fresh 5-question recall quiz. |
| Voice | Speak questions and quiz answers (offline speech recognition). Listen buttons read lessons, answers and questions aloud. |
| The "?" assistant | Say or type "take me to the quiz page", "open lesson 3", "dark mode", or ask any question about the book. |
| Thirukkural of the day | The Valluvar button (top right) shows one kural a day with the Tamil couplet, English translation and meaning in English and Tamil. |
| Comfort | Light, dark or system mode, four colour themes, text size, speech speed, collapsible sidebar. |

## 3. How it works (architecture)

```
 Browser (React + Tailwind)  ---->  FastAPI backend (port 8000)  ---->  llama-server (llama.cpp, port 8089)
   - pages, quizzes, voice UI          - PDF reading + OCR                    - Gemma 3 4B (Q4_K_M, GGUF)
   - records microphone as WAV         - topic detection                      - runs on the CPU
   - speaks with the OS voices         - BM25 search over the book
                                       - prompts, caching, quiz checks
                                       - speech to text (faster-whisper)
                                          data/  = uploaded books, cached lessons (JSON on disk)
                                          models/ = Gemma + Whisper (Tamil, English)
```

Everything talks over `127.0.0.1`. The built website makes no external requests; the backend only contacts the
local model server.

**Reading a PDF** (`ingest` in `backend/app.py`)
1. Text is extracted with PyMuPDF. Pages with little text are read with OCR (Tesseract, using the bundled `tessdata`
   for Tamil and English). If a page has hardly any Tamil, an English-only pass is used to avoid junk.
2. Page numbers, manuscript line numbers and running headers are removed.
3. Cover, copyright and contents pages are filtered out so they never become "lessons".
4. Topics come from real section headings (numbered or known section names for papers, font-size/bold headings
   for books), else per page.

**Teaching** (grounded generation, no model training needed)
- The model only ever sees the text of the chosen topic and a short fixed task. It is told to use only that text.
- Lessons use a fixed format (one line, key ideas, example, remember), a low temperature and repetition penalties.
- Lessons, quizzes and translations are cached on disk, so each is generated once.
- Questions are answered by BM25 retrieval (with 3-letter pieces for Tamil) of the 3 best passages. A Tamil
  question on an English book is first translated to English for the search.
- Quizzes are written by the model in a strict format, parsed and validated by code, options are shuffled by the
  server, and bad output is retried once. Written answers are marked 0, 1 or 2 against the book's ideal answer with
  feedback.

**Voice**
- Speech to text: faster-whisper on the CPU. Tamil: `bhashascribe-whisper-small-ct2` (Apache-2.0); English:
  `Systran/faster-whisper-small`. The browser records 16 kHz mono WAV itself, so no extra audio software is needed.
- Text to speech: the browser's built-in speech synthesis with voices already installed on the computer.

## 4. Models and data

| Part | What | Licence |
| --- | --- | --- |
| Language model | Gemma 3 4B instruction-tuned, GGUF Q4_K_M (`ggml-org/gemma-3-4b-it-GGUF`) | Gemma terms: https://ai.google.dev/gemma/terms |
| Speech to text | faster-whisper small (English), BhashaScribe Whisper small CT2 (Tamil) | MIT / Apache-2.0 |
| OCR | Tesseract with `eng` and `tam` data | Apache-2.0 |
| PDF reading | PyMuPDF | AGPL-3.0 |
| Thirukkural | Tamil couplets, G. U. Pope English translation and prose meaning from the open dataset `tk120404/thirukkural` | Apache-2.0 (dataset) |

**Why Gemma 3 4B:** we ran the same lessons through Gemma 3 4B and a Tamil-specific 2B model (`compare.bat`). Gemma
was more accurate in English and its Tamil was readable; the 2B model copied text back or produced nonsense. Gemma is
used as it is, with no fine-tuning. KALVI's own work is everything around it: OCR, topic detection, retrieval,
prompting, validation, quiz marking, voice and the learning interface.

**Data:** KALVI does not train on anything. It reads only the PDF the student uploads. Uploaded books and progress
stay on the laptop (`data/` folder, browser storage). Test material so far: a software-architecture workbook and a
dental-imaging research paper.

## 5. Install and run

### One-time setup (needs internet)
1. Unzip the folder.
2. In PowerShell:
   ```
   winget install Python.Python.3.12
   winget install llama.cpp
   ```
3. Restart the laptop.
4. Double-click `setup.bat`. It creates a Python environment, downloads Gemma 3 4B (about 2.5 GB, saved as
   `models\gemma.gguf`) and the two speech models. Wait for "Setup finished". If the download breaks, run it again.

### Every day (no internet needed)
1. Double-click `start.bat`. Two black windows open. Keep both open.
2. The browser opens `http://127.0.0.1:8000`. Choose a language, open Library and upload a PDF.
3. Close both windows to stop.

The sidebar shows a version label (for example "v14"). If you do not see the newest version, an old KALVI is still
running: close every KALVI window, start again, and press Ctrl+F5.

### Windows Tamil voice (for the Listen buttons)
Settings > Time & language > Language & region > Tamil > Language options > Speech. In KALVI, Settings > "Voices on
this computer" shows which voices were found.

## 6. Files in this folder

| File | Purpose |
| --- | --- |
| `setup.bat` | One-time install of packages and models |
| `start.bat` | Run KALVI on this laptop, fully offline |
| `start-phone.bat` | Same, but reachable from a phone on the same Wi-Fi (see below) |
| `deploy-online.bat`, `deploy_online.py` | Publish an online demo to Hugging Face Spaces |
| `switch-model.bat` | Switch between Gemma 3 4B and the Tamil-LM 2B model |
| `compare.bat`, `compare.py` | Run the same lessons through every model in `models\` and write `compare-report.txt` |
| `backend/app.py` | The whole server: reading, topics, search, lessons, quizzes, Thirukkural |
| `backend/voice.py` | Speech to text |
| `backend/kural.json` | The 1330 kurals |
| `web/src/` | The website source (React). `web/dist/` is the built site, so Node.js is only needed if you edit the source |
| `tessdata/` | OCR language data |
| `Dockerfile` | Used by the online demo |

## 7. Try it on a phone

`start-phone.bat` serves the same site to phones on your Wi-Fi: open `http://<laptop IP>:8000` (the IP is printed in
the window). Reading, quizzes and Listen work. Chrome blocks the microphone on plain `http`, so for voice input open
`chrome://flags`, search "Insecure origins treated as secure", add the address, enable it and restart Chrome. The
model still runs on the laptop; a phone cannot run it by itself.

## 8. Online demo (optional, not offline)

The laptop version is the real product. For a public link, `deploy-online.bat` publishes a free Hugging Face Space
that asks Google's hosted Gemma instead of a local model.

1. Create a Hugging Face token with Write access and a Google AI Studio API key (https://aistudio.google.com/apikey).
2. Double-click `deploy-online.bat` and answer the three questions.
3. After about 5 minutes the Space is live. Voice input is off online. The Library page tells users that the text of
   uploaded books is sent to Google, so only public study material should be used.

Environment variables the server understands: `KALVI_API_KEY` (turns online mode on), `KALVI_API_URL`,
`KALVI_API_MODEL` (default `gemma-3-27b-it`), `KALVI_LLM_PORT` (default 8089).

## 9. Security, privacy and responsible AI

- **Offline by design.** No account, no tracking, no cloud call in the laptop version. Uploaded books, lessons and
  recordings stay on the laptop. Recordings are processed in memory and not saved.
- **Grounded answers.** Lessons and answers use only the uploaded book, and "From page ..." shows the source. If
  the book has too little text on a topic, KALVI says so instead of inventing a lesson.
- **Honest about mistakes.** A 4B model can still be wrong or write imperfect Tamil. Key points quote the book
  directly so a student or teacher can check.
- **Safety.** KALVI uses Gemma as released, so Gemma's built-in safety training applies, but KALVI adds no extra
  content filter. Add one, and have a teacher review output, before real classroom use.
- **Children's data.** Progress is stored only in the browser on that laptop. The online demo is for public material
  only.
- **Licences.** Gemma has its own terms (linked above). PyMuPDF is AGPL-3.0, which matters if KALVI is ever offered as
  a hosted service to others.
- **Thirukkural meanings.** The English translation and meaning are from public sources. The Tamil meaning is written
  by the model in simple words and should be reviewed by a Tamil teacher.

## 10. Scalability and real-world use

- **One laptop per classroom or library.** Students share a laptop; every book and quiz works offline. Teachers can
  upload the state-board textbooks once.
- **Wider reach:** the lesson pipeline is language-neutral (the language is a setting plus Tamil/English labels and
  prompts), so another Indian language needs a model that handles it, OCR data, a speech model and a word list for
  the labels.
- **Better hardware:** a laptop with a GPU, or a small server in a school, would give faster answers and allow a
  bigger model for the whole class on a local network (`start-phone.bat` already serves other devices).
- **Next steps:** a KALVI-specific adapter trained on lesson and quiz examples; a teacher dashboard showing class
  weak topics; diagram understanding; a phone version using a 1B model on-device.

## 11. Known limits (please read)

- Roadmap topics come from page headings and keep the book's own language (Tamil mode translates the names).
- Diagrams and pictures are not understood, only the printed words.
- Picture-only PDFs take a few minutes to read the first time.
- Search matches words, so questions work best with words used in the book.
- Replies take a few seconds to a minute on a CPU laptop (about 8 to 10 words per second).
- Speech recognition in Tamil is not perfect, so spoken questions can be misheard. Typing is always available.
- Not yet measured: learning gain. The submission plan is a short before/after quiz with a small group of real
  students, and a Tamil teacher's review of the Tamil lessons. No results are claimed here.

## 12. If something goes wrong

- Red "model is not running" message: wait a minute and read the model window for errors.
- `start.bat` closes straight away: open Command Prompt in the folder and run it there to see the error.
- "py is not recognized": restart the laptop after installing Python.
- Port 8000 or 8089 busy: close all KALVI windows and try again.
- Old look after an update: close every KALVI window, start again, press Ctrl+F5.

## 13. Credits

Gemma 3 by Google. faster-whisper (SYSTRAN). BhashaScribe Tamil Whisper (CT2 conversion). Tesseract OCR. PyMuPDF.
llama.cpp. Thirukkural data: tk120404/thirukkural; English verse translation by G. U. Pope. React, Tailwind CSS, FastAPI.
