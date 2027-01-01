<div align="center">

# 📚 KALVI · கல்வி

### A bilingual Tamil-English AI learning companion that works with **no internet**

*Turn any school textbook PDF into a personal tutor for a rural schoolgirl, on one ordinary laptop.*

**Sadana · Problem Statement 2: Accessible Learning**

</div>

---

<br>

## 📑 Contents

1. [Solution overview and key features](#1--solution-overview-and-key-features)
2. [Technology stack and system architecture](#2--technology-stack-and-system-architecture)
3. [GenAI models and components used](#3--genai-models-and-components-used)
4. [Data sources and processing approach](#4--data-sources-and-processing-approach)
5. [Security, privacy and responsible AI](#5--security-privacy-and-responsible-ai)
6. [Scalability and real-world application](#6--scalability-and-real-world-application)
7. [Install and run](#7--install-and-run)
8. [Repository map](#8--repository-map)
9. [Known limits (honest list)](#9--known-limits-honest-list)
10. [Troubleshooting](#10--troubleshooting)
11. [Credits](#11--credits)

<br>

---

<br>

## 1 · Solution overview and key features

<br>

### 🌱 The problem

Many rural schoolgirls in Tamil Nadu study from printed books, often in English or mixed-language material. They have:

- 📵 little or no internet
- 👩‍🏫 nobody at home who can explain a hard page
- 📉 a risk of falling behind fast, especially after an **interrupted education**

<br>

### 💡 Our answer

**KALVI** takes the book a girl already has (as a PDF), and turns it into:

- a **roadmap** of topics
- **simple lessons** in Tamil or English
- **quizzes** she can type *or speak* answers to
- a **voice assistant** she can ask anything about her book

Everything runs on **one laptop, fully offline**. One laptop in a school, library or community centre can serve many girls.

<br>

### 👧 Who it is for

| | |
|---|---|
| **Learners** | Rural schoolgirls, Classes 6 to 10, including girls returning after a break in schooling |
| **Barriers removed** | Language (English text, Tamil-speaking learner) · no internet · no tutor · low reading confidence |

<br>

### ✨ Key features

<br>

**📖 Learning**

- 🌐 **Tamil or English**, chosen on the first screen and changeable any time. In Tamil mode the interface, topic names, lessons and quizzes are in Tamil.
- 📄 **Upload any PDF**, including scanned, picture-only books (read with OCR in Tamil and English).
- 🗺️ **Roadmap**: the book becomes a clickable learning path, grouped by chapter.
- 🧒 **Lessons in four parts**: *In one line → Key ideas → Everyday example → Remember.*
- 🎚️ **Three levels**: Simpler · Normal · More detail.
- 📌 **Key points quoted from the book**, as whole sentences, so a student or teacher can check the lesson against the source.

<br>

**🗣️ Voice**

- 🎤 **Speak your question**, and KALVI answers only from your book and shows the pages it used.
- 🔊 **Listen buttons** read lessons, answers and quiz questions aloud.
- ❓ **The "?" assistant**: say *"take me to the quiz page"*, *"open lesson 3"*, *"dark mode"*, or ask a question.

<br>

**📝 Practice**

- ✅ **Multiple-choice quizzes** (3 questions) with a reason for every wrong answer.
- ✍️ **Written or spoken answers**, marked 0 / 1 / 2 against the book's own ideal answer, with feedback.
- 🔁 **Revision list**: topics scored below 60% are flagged to revisit.
- 🏆 **Completed lessons**: finish a lesson and get its quiz fully right, and it moves to a Completed page with a fresh **5-question recall quiz**.

<br>

**🎨 Comfort and culture**

- 📚 **Subjects**: Maths, Science, Social Science, Tamil, English, Computer, Other, and students can **add their own**.
- 🌙 Light, dark or system mode · 4 colour themes · text size · speech speed · collapsible sidebar.
- 📜 **Thirukkural of the day**: tap the small Valluvar at the top right for one kural, its English translation, and the meaning in English and Tamil.

<br>

---

<br>

## 2 · Technology stack and system architecture

<br>

### 🧱 Stack at a glance

| Layer | Technology |
|---|---|
| **Frontend** | React · Tailwind CSS · Vite (built once, served as static files) |
| **Backend** | Python · FastAPI · uvicorn |
| **Language model** | Gemma 3 4B (Q4_K_M, GGUF) served by **llama.cpp** (`llama-server`) |
| **Speech to text** | faster-whisper (Tamil and English models) |
| **Text to speech** | Browser speech synthesis with voices already on the computer |
| **PDF and OCR** | PyMuPDF · Tesseract OCR (Tamil + English) |
| **Retrieval** | BM25 search over the book (no vector database, no cloud) |
| **Storage** | Plain JSON files on disk + browser local storage for progress |

<br>

### 🏗️ Architecture

```
┌──────────────────────┐      ┌─────────────────────────────┐      ┌──────────────────────────┐
│  Browser (React)     │      │  FastAPI backend  :8000     │      │  llama-server  :8089     │
│                      │      │                             │      │                          │
│  • roadmap, lessons  │ ───► │  • PDF reading + OCR        │ ───► │  • Gemma 3 4B (GGUF)     │
│  • quizzes, progress │      │  • topic and chapter finder │      │  • runs on the CPU       │
│  • records mic (WAV) │ ◄─── │  • BM25 search in the book  │ ◄─── │  • no GPU needed         │
│  • speaks with OS    │      │  • prompts, cache, quiz QA  │      │                          │
│    voices            │      │  • speech to text (Whisper) │      └──────────────────────────┘
└──────────────────────┘      └──────────────┬──────────────┘
                                             │
                                  ┌──────────▼───────────┐
                                  │  data/    books + cached lessons
                                  │  models/  Gemma + Whisper
                                  └──────────────────────┘
```

<br>

> 🔒 Everything talks over `127.0.0.1`. The built website makes **no external requests**, and the backend only contacts the local model server.

<br>

### 🔄 What happens when a student uses it

1. **Upload** → the PDF is read, cleaned, split into topics and chapters.
2. **Open a topic** → only that topic's text goes to the model, with a short fixed task.
3. **Read and listen** → lesson, key points and a quiz appear; the result is cached.
4. **Ask by voice** → Whisper turns speech into text, BM25 finds the best 3 passages, Gemma answers from them.
5. **Progress** is saved in the browser, so the next session continues where she stopped.

<br>

---

<br>

## 3 · GenAI models and components used

<br>

| Component | Model | Job | Licence |
|---|---|---|---|
| 🧠 **Language model** | **Gemma 3 4B instruction-tuned**, GGUF Q4_K_M | Lessons, key-point translation, quizzes, answers, marking, Tamil translation of headings | Gemma terms |
| 🎙️ **Speech to text (English)** | Systran `faster-whisper-small` | Spoken English questions and answers | MIT |
| 🎙️ **Speech to text (Tamil)** | BhashaScribe Whisper small (CT2) | Spoken Tamil questions and answers | Apache-2.0 |
| 👁️ **OCR** | Tesseract (`eng` + `tam`) | Scanned and picture-only pages | Apache-2.0 |
| 🔎 **Retrieval** | BM25 with 3-letter pieces for Tamil | Finds the passages that answer a question | (our code) |

<br>

### 🤔 Why Gemma 3 4B?

We ran the same lessons through **Gemma 3 4B** and a **Tamil-specific 2B model** (`compare.bat` does this on your own books).

- Gemma was **more accurate in English** and its **Tamil was readable**.
- The 2B model often copied text back or produced nonsense.
- 4B at Q4 runs on a normal **16 GB laptop with no GPU**, which is the whole point.

<br>

### 🧩 What is *ours* (and not just "Gemma")

Gemma is used **as released, with no fine-tuning**. KALVI's own work is everything around it:

- OCR pipeline with Tamil / English switching
- Topic and chapter detection from headings and the contents page
- Grounded prompting so the model only sees the chosen topic
- BM25 retrieval, including for Tamil
- Quiz generation in a strict format, with **code that validates, shuffles and retries**
- Marking of written and spoken answers
- Batched, cached Tamil translation of chapter and topic names
- The full voice interface and the learning UI

<br>

---

<br>

## 4 · Data sources and processing approach

<br>

### 📥 Data sources

| Source | Used for |
|---|---|
| **The PDF the student uploads** | The only learning content. KALVI never trains on it. |
| **Thirukkural dataset** (`tk120404/thirukkural`, Apache-2.0) | Tamil couplets, G. U. Pope's English translation, prose meanings |
| **Test material so far** | A software-architecture workbook and a dental-imaging research paper |

No student data is collected. No datasets are used to train anything.

<br>

### ⚙️ Processing pipeline

**Step 1 · Read the PDF**

- Text is extracted with PyMuPDF.
- Pages with little text go through OCR. If a page has almost no Tamil, an English-only pass avoids junk.
- Page numbers, line numbers and repeated headers are removed.

<br>

**Step 2 · Clean and structure**

- Cover, copyright and contents pages are filtered out so they never become "lessons".
- Topics come from real headings (numbered sections, font size and bold for books).
- Chapters come from the book's contents page.

<br>

**Step 3 · Teach (grounded generation)**

- The model sees **only the text of the chosen topic** and a short fixed task.
- Lessons use a fixed format, a low temperature and repetition penalties.
- Everything generated is **cached on disk**, so each item is made once.

<br>

**Step 4 · Answer questions**

- BM25 picks the **3 best passages**. A Tamil question on an English book is first translated to English for the search.
- The answer shows **"From page …"** so it can be checked.

<br>

**Step 5 · Quizzes**

- The model writes questions in a strict format. Code **parses, validates and shuffles** them, and retries once on bad output.

<br>

---

<br>

## 5 · Security, privacy and responsible AI

<br>

### 🔐 Privacy by design

- ✅ **Offline by default**: no account, no tracking, no cloud call in the laptop version.
- ✅ **Books, lessons and progress stay on the laptop** (`data/` folder and browser storage).
- ✅ **Voice recordings are processed in memory** and never saved.
- ✅ **No student personal details are requested**, so there is nothing to leak.

<br>

### 🛡️ Responsible AI

| Principle | How KALVI does it |
|---|---|
| **Grounded, not invented** | Lessons and answers use only the uploaded book. If a topic has too little text, KALVI says so instead of making a lesson up. |
| **Checkable** | Key points quote the book directly, and answers show their source pages. |
| **Honest about mistakes** | A 4B model can be wrong or write imperfect Tamil. The app and this README say so. |
| **Safety** | Gemma's built-in safety training applies. KALVI adds no extra filter yet, so a teacher should review output before classroom use. |
| **Children's data** | Progress lives only in the browser on that laptop. |

<br>

### ⚖️ Licences worth knowing

- **Gemma** has its own terms (https://ai.google.dev/gemma/terms).
- **PyMuPDF is AGPL-3.0**, which matters if KALVI is ever offered as a hosted service.
- The Tamil **Thirukkural meanings** are written by the model and should be reviewed by a Tamil teacher.

<br>

### 🌐 The optional online demo

The laptop version is the real product. For a public link, `deploy-online.bat` publishes a free Hugging Face Space that asks Google's hosted Gemma instead of a local model. In that demo, **book text is sent to Google**, so the page warns users to upload only public study material.

<br>

---

<br>

## 6 · Scalability and real-world application

<br>

### 🏫 Where it fits today

- **One laptop per classroom or library.** Students share it, and every book and quiz works offline.
- **A teacher or NGO uploads the state-board textbooks once**, and every girl gets lessons and quizzes from them.
- **Catch-up learning** for girls returning after a break, because she can start anywhere and ask anything.

<br>

### 📈 How it grows

| Direction | What it needs |
|---|---|
| **More schools** | Copy the folder. No servers and no per-student cost. |
| **Class use** | A school PC with a GPU or a small local server gives faster answers and a bigger model for the whole class. `start-phone.bat` already serves phones on the same Wi-Fi. |
| **More languages** | The pipeline is language-neutral. A new Indian language needs a model that handles it, OCR data, a speech model and a word list for the labels. |
| **Teacher dashboard** | Show class-wide weak topics from the existing quiz scores. |
| **Better Tamil** | A KALVI-specific adapter trained on lesson and quiz examples. |
| **On-device phones** | A 1B model running on the phone itself. |

<br>

### 🎯 How we will measure impact

*Not yet measured, so no results are claimed here.* The plan is a short **before / after quiz with a small group of real students**, and a **Tamil teacher's review** of the Tamil lessons.

<br>

---

<br>

## 7 · Install and run

<br>

### 🛠️ One-time setup (needs internet)

1. Download or clone this repository and unzip it.
2. Open **PowerShell** and run:
   ```
   winget install Python.Python.3.12
   winget install llama.cpp
   ```
3. **Restart the laptop.**
4. Double-click **`setup.bat`**. It creates a Python environment and downloads Gemma 3 4B (about 2.5 GB, saved as `models\gemma.gguf`) and the two speech models.
5. Wait for **"Setup finished"**. If a download breaks, just run it again.

<br>

### ▶️ Every day (no internet needed)

1. Double-click **`start.bat`**. Two black windows open. **Keep both open.**
2. The browser opens `http://127.0.0.1:8000`.
3. Choose **Tamil or English**, open **Library**, and upload a PDF.
4. Close both windows to stop.

<br>

> 💡 The sidebar shows a version label. If you do not see the newest version, an old KALVI is still running: close every KALVI window, start again and press **Ctrl + F5**.

<br>

### 🔊 Tamil voice for the Listen buttons

Windows: **Settings → Time & language → Language & region → Tamil → Language options → Speech**.
In KALVI, **Settings → Voices on this computer** shows which voices were found.

<br>

### 📱 Try it on a phone

`start-phone.bat` serves the same site to phones on your Wi-Fi. Open `http://<laptop IP>:8000` (the IP is printed in the window). Reading, quizzes and Listen work. Chrome blocks the microphone on plain http, so for voice input open `chrome://flags`, search *"Insecure origins treated as secure"*, add the address, enable it and restart Chrome. The model still runs on the laptop.

<br>

### ☁️ Online demo (optional)

1. Create a Hugging Face token with **Write** access and a Google AI Studio API key.
2. Double-click **`deploy-online.bat`** and answer the three questions.
3. After about 5 minutes the Space is live. Voice input is off online.

Environment variables the server understands: `KALVI_API_KEY` (turns online mode on), `KALVI_API_URL`, `KALVI_API_MODEL` (default `gemma-3-27b-it`), `KALVI_LLM_PORT` (default `8089`).

<br>

---

<br>

## 8 · Repository map

<br>

| Path | Purpose |
|---|---|
| `setup.bat` | One-time install of packages and models |
| `start.bat` | Run KALVI on this laptop, fully offline |
| `start-phone.bat` | Same, but reachable from phones on the same Wi-Fi |
| `deploy-online.bat`, `deploy_online.py` | Publish an online demo to Hugging Face Spaces |
| `switch-model.bat` | Switch between Gemma 3 4B and the Tamil 2B model |
| `compare.bat`, `compare.py` | Run the same lessons through every model and write `compare-report.txt` |
| `backend/app.py` | The server: reading, topics, search, lessons, quizzes, Thirukkural |
| `backend/voice.py` | Speech to text |
| `backend/kural.json` | The 1330 kurals |
| `web/src/` | The website source (React). `web/dist/` is the built site, so **Node.js is only needed if you edit the source** |
| `tessdata/` | OCR language data (English and Tamil) |
| `Dockerfile` | Used by the online demo |

<br>

---

<br>

## 9 · Known limits (honest list)

<br>

- 🖼️ Diagrams and pictures are **not understood**, only printed words.
- 🐢 Replies take a few seconds to a minute on a CPU laptop (about 8 to 10 words per second).
- 🗒️ Picture-only PDFs take a few minutes to read the first time.
- 🔤 Search matches words, so questions work best with words used in the book.
- 🎙️ Tamil speech recognition is **not perfect**. Typing is always available.
- 🈶 Tamil is written by a 4B model, so it can be imperfect. Topic names in Tamil mode are translated in batches the first time a book is opened, then cached.
- 📏 Not yet measured: learning gain.

<br>

---

<br>

## 10 · Troubleshooting

<br>

| Problem | Fix |
|---|---|
| Red **"model is not running"** | Wait a minute and read the model window for errors. |
| `start.bat` closes straight away | Open Command Prompt in the folder and run it there to see the error. |
| `py is not recognized` | Restart the laptop after installing Python. |
| Port 8000 or 8089 busy | Close all KALVI windows and try again. |
| Old look after an update | Close every KALVI window, start again, press **Ctrl + F5**. |
| **"Failed to fetch"** when uploading | The server window closed or crashed. Run `start.bat` again and use only `http://127.0.0.1:8000`. |

<br>

---

<br>

## 11 · Credits

<br>

Gemma 3 by Google · faster-whisper (SYSTRAN) · BhashaScribe Tamil Whisper (CT2 conversion) · Tesseract OCR · PyMuPDF · llama.cpp · Thirukkural data from `tk120404/thirukkural`, English verse translation by G. U. Pope · React · Tailwind CSS · FastAPI

<br>

<div align="center">

**KALVI · கல்வி**

*Every girl deserves a teacher who is always there.*

</div>