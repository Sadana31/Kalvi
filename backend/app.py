"""KALVI: offline Tamil-English tutor. Everything runs on this computer."""
import json
import re, math, os, random, re, sys, threading, uuid
from collections import Counter
from datetime import date
from pathlib import Path

import httpx, pymupdf
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.responses import JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import voice
DATA = ROOT / "data"
DATA.mkdir(exist_ok=True)
TESSDATA = str(ROOT / "tessdata")
LLM = f"http://127.0.0.1:{os.environ.get('KALVI_LLM_PORT', '8089')}"   # llama-server
# Online demo mode: set KALVI_API_KEY and the same Gemma family answers from Google's API instead of the local model.
API_KEY = os.environ.get("KALVI_API_KEY", "")
API_URL = os.environ.get("KALVI_API_URL", "https://generativelanguage.googleapis.com/v1beta/openai").rstrip("/")
API_MODEL = os.environ.get("KALVI_API_MODEL", "gemma-3-27b-it")
REMOTE = bool(API_KEY)
CHAT = f"{API_URL}/chat/completions" if REMOTE else f"{LLM}/v1/chat/completions"
HEADERS = {"Authorization": f"Bearer {API_KEY}"} if REMOTE else {}
MAX_BYTES = 60 * 1024 * 1024
TAMIL = re.compile(r"[\u0B80-\u0BFF]")

SUBJECTS = ("maths", "science", "social", "tamil", "english", "computer", "other")
HINTS = {
    "maths": "algebra geometry equation theorem fraction triangle arithmetic calculus integer polynomial ratio mathematics maths கணிதம் எண் வடிவியல் சமன்பாடு",
    "science": "physics chemistry biology cell atom energy force molecule plant organism experiment science அறிவியல் இயற்பியல் வேதியியல் உயிரியல்",
    "social": "history geography civics economics government democracy map empire constitution society சமூக வரலாறு புவியியல் குடிமையியல்",
    "tamil": "இலக்கணம் செய்யுள் திருக்குறள் கவிதை தமிழ் இலக்கியம் எழுத்து சொல் பொருள்",
    "english": "grammar noun verb adjective poem prose essay story vocabulary sentence english",
    "computer": "computer software algorithm network database programming code system architecture api internet",
}
SUBJECT_FILE = DATA / "subjects.txt"                 # subjects the student added, one per line


def custom_subjects():
    try:
        return [l.strip() for l in SUBJECT_FILE.read_text(encoding="utf-8").splitlines() if l.strip()]
    except OSError:
        return []


def valid_subject(name):
    return name in SUBJECTS or name in custom_subjects()


VERSION = "v15b 01-Jan"
app = FastAPI(title="KALVI")


@app.middleware("http")
async def no_stale_pages(request, call_next):
    """Always load the newest page after an update (the hashed asset files are safe to cache)."""
    response = await call_next(request)
    if not request.url.path.startswith(("/assets/", "/api/")):
        response.headers["Cache-Control"] = "no-store"
    return response
jobs = {}                               # doc id -> progress


def guess_subject(name, chunks):
    sample = (name + " " + " ".join(c["text"] for c in chunks[:12])).lower()
    words = Counter(re.findall(r"[\w\u0B80-\u0BFF]+", sample))
    best, top = "other", 1
    for subject, hint in HINTS.items():
        score = sum(words[w] for w in hint.split())
        if score > top:
            best, top = subject, score
    return best


# ---------- reading the PDF ----------
def tamil_share(text):
    letters = [c for c in text if c.isalpha() or TAMIL.match(c)]
    return sum(bool(TAMIL.match(c)) for c in letters) / max(len(letters), 1)


def ocr(page, language):
    tp = page.get_textpage_ocr(language=language, dpi=200, full=True, tessdata=TESSDATA)
    return page.get_text(textpage=tp).strip()


def page_text(page, english_only=False):
    text = page.get_text().strip()
    # Picture pages (scans, slide exports) carry little or no real text: OCR them.
    if page.get_images() or len(text) < 100:
        try:
            found = ocr(page, "eng" if english_only else "tam+eng")
            # An English page read with Tamil switched on turns diagrams into junk Tamil.
            if not english_only and tamil_share(found) < 0.15:
                found = ocr(page, "eng")
            if len(found) > len(text):
                return found, True
        except Exception as e:
            print("OCR failed:", e)
    return text, False


def page_headings(page):
    """Lines set bigger or bolder than the body text, in reading order."""
    sizes, lines = Counter(), []
    for b in page.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            spans = [x for x in l["spans"] if x["text"].strip()]
            text = " ".join("".join(x["text"] for x in spans).split())
            if not spans or not text:
                continue
            size = max(x["size"] for x in spans)
            bold = all(x["flags"] & 16 or "bold" in x["font"].lower() for x in spans)
            sizes[round(size)] += len(text)
            lines.append((text, size, bold))
    if not sizes:
        return []
    body = sizes.most_common(1)[0][0]
    return [t for t, size, bold in lines
            if 3 < len(t) <= 80 and t[0].isalnum() and not t.endswith((".", ",", ";"))
            and (size >= body + 1.5 or (bold and size >= body - .5))]


NUMBER_ONLY = re.compile(r"^[\s\d.,:;()\[\]-]*$")


def clean(text):
    """Drop lines that are only numbers (manuscript line numbers, page numbers)."""
    keep = [l for l in text.splitlines()
            if (not NUMBER_ONLY.match(l) or not l.strip()) and not (len(l.strip()) <= 2 and l.isascii())]
    return "\n".join(keep).strip()


def repeated_lines(doc):
    """Lines printed on many pages (running headers) tell the model nothing."""
    pages = {}
    for c in doc["chunks"]:
        pages.setdefault(c["page"], set()).update(l.strip() for l in c["text"].splitlines())
    counts = Counter(l for lines in pages.values() for l in lines if l)
    return {l for l, n in counts.items() if len(pages) > 5 and n > len(pages) * .3}


def chunk(pages, size=900, overlap=150):
    out = []
    for number, text in pages:
        # drop copyright / website lines that repeat on every page
        lines = [l for l in clean(text).splitlines() if not re.search(r"©|www\.|all rights reserved", l, re.I)]
        text = re.sub(r"[ \t]+", " ", "\n".join(lines)).strip()
        start = 0
        while start < len(text):
            piece = text[start:start + size]
            if len(piece) > 40:
                out.append({"page": number, "text": piece})
            if start + size >= len(text):
                break
            start += size - overlap
    return out


def chapters_of(pdf):
    """Chapters from the book's own contents page, each with the section headings found inside it."""
    letters = lambda s: "".join(c for c in s.lower() if c.isalpha() or TAMIL.match(c))
    entries, at = [], 0
    for i in range(min(30, len(pdf))):
        found, num, title = [], 0, ""
        for line in (l.strip() for l in pdf[i].get_text().splitlines()):
            m = re.match(r"^(\d{1,2})\s*[.)]\s*(\D.*?)(?:[\s.…]{2,}(\d{1,4}))?$", line)
            if m:
                num, title = int(m[1]), m[2]
                if m[3]:
                    found.append((title, int(m[3]))); title = ""
            elif title and line.isdigit():
                found.append((title, int(line))); title = ""
            elif title and line:
                title = f"{title} {line}" if len(title) < 90 else ""
        if len(found) >= 3 and [p for _, p in found] == sorted(p for _, p in found):
            entries, at = found, i
            break
    if not entries:
        return []
    texts = [letters(p.get_text()) for p in pdf]
    votes = Counter()                      # printed page numbers differ from PDF pages by a fixed amount
    for title, printed in entries:
        hit = next((i for i in range(at + 1, len(texts)) if letters(title) in texts[i]), None)
        if hit is not None:
            votes[hit - printed] += 1
    if not votes:
        return []
    offset = votes.most_common(1)[0][0]
    starts = [max(0, min(len(pdf) - 1, p + offset)) for _, p in entries]
    out = []
    for k, (title, _) in enumerate(entries):
        first = starts[k]
        end = max(first + 1, starts[k + 1] if k + 1 < len(starts) else len(pdf))
        heads, sizes, last = [], Counter(), None
        for i in range(first, end):
            for b in pdf[i].get_text("dict")["blocks"]:
                for l in b.get("lines", []):
                    spans = [x for x in l["spans"] if x["text"].strip()]
                    if not spans:
                        continue
                    text = " ".join("".join(x["text"] for x in l["spans"]).split())
                    size = round(max(x["size"] for x in spans))
                    sizes[size] += len(text)
                    bold = all(x["flags"] & 16 or "bold" in x["font"].lower() for x in spans)
                    if not bold or len(text) < 4:
                        last = None
                        continue
                    if last and last[0] == (i, size):          # a heading wrapped onto a second line
                        heads[-1][2] += " " + text
                    else:
                        heads.append([i, size, text, text])
                    last = ((i, size),)
        body = sizes.most_common(1)[0][0] if sizes else 12
        heads = [h for h in heads if body + 2 <= h[1] < body + 7 and h[2].lower() != "keywords"]
        big = max((h[1] for h in heads), default=0)
        main = [h for h in heads if h[1] >= big - 1]
        heads = main if len(main) >= 2 else heads
        marks = [(first, "", "Introduction")] + [(h[0], h[3], h[2]) for h in heads]
        sections = []
        for j, (page, key, name) in enumerate(marks):
            stop_page, stop = (marks[j + 1][0], marks[j + 1][1]) if j + 1 < len(marks) else (end - 1, "")
            sections.append({"title": name, "pages": list(range(page + 1, stop_page + 2)), "start": key, "end": stop})
        out.append({"title": title, "sections": sections})
    return out


def ingest(doc_id, name, raw, subject=""):
    job = jobs[doc_id]
    try:
        with pymupdf.open(stream=raw, filetype="pdf") as pdf:
            job["total"] = len(pdf)
            pages, heads = [], {}
            for i, page in enumerate(pdf):
                # Once five pages in a row show no Tamil, skip the slower Tamil pass.
                # Every tenth page is still checked, in case the book is mixed.
                recent = [tamil_share(t) for _, t in pages[-5:]]
                english = len(recent) == 5 and max(recent) < 0.15 and i % 10 != 0
                text, used = page_text(page, english)
                pages.append((i + 1, text))
                heads[i + 1] = [] if used else page_headings(page)
                job["done"] = i + 1
                job["ocr"] += used
            chapters = chapters_of(pdf)
        chunks = chunk(pages)
        if not chunks:
            raise ValueError("No readable text found in this PDF.")
        record = {"id": doc_id, "name": name, "pages": len(pages), "ocr": job["ocr"], "chunks": chunks, "heads": heads, "chapters": chapters,
                  "subject": subject if valid_subject(subject) else guess_subject(name, chunks)}
        (DATA / f"{doc_id}.json").write_text(json.dumps(record, ensure_ascii=False), encoding="utf-8")
        job["status"] = "ready"
    except Exception as e:
        job.update(status="error", error=str(e))


def load(doc_id):
    path = DATA / f"{doc_id}.json"
    if not re.fullmatch(r"[0-9a-f]{12}", doc_id) or not path.exists():
        raise HTTPException(404, "Document not found")
    return json.loads(path.read_text(encoding="utf-8"))


# ---------- search (BM25) ----------
STOP = set("a an the is are was of to in on and or for what which how why when does do explain me about this that it with be can".split())


def tokens(text):
    out = []
    for w in re.findall(r"[\u0B80-\u0BFF]+|[a-z0-9]+", text.lower()):
        if TAMIL.match(w):                       # Tamil words carry suffixes, so match on pieces
            out += [w[i:i + 3] for i in range(max(1, len(w) - 2))]
        elif w not in STOP:
            out.append(w[:-1] if len(w) > 3 and w.endswith("s") else w)
    return out


def search(chunks, query, k=3):
    docs = [Counter(tokens(c["text"])) for c in chunks]
    avg = sum(sum(d.values()) for d in docs) / len(docs) or 1
    q = set(tokens(query))
    df = {t: sum(t in d for d in docs) for t in q}
    scored = []
    for i, d in enumerate(docs):
        length = sum(d.values())
        s = sum(math.log(1 + (len(docs) - df[t] + .5) / (df[t] + .5)) * d[t] * 2.2 /
                (d[t] + 1.2 * (.25 + .75 * length / avg)) for t in q if d[t])
        if s > 0:
            scored.append((s, i))
    return [chunks[i] for _, i in sorted(scored, reverse=True)[:k]]


# ---------- the model ----------
def payload(messages, **kw):
    if REMOTE:                                     # hosted Gemma takes plain user messages and standard settings only
        text = "\n\n".join(m["content"] for m in messages if m["role"] == "system")
        rest = [dict(m) for m in messages if m["role"] != "system"]
        if text and rest:
            rest[0]["content"] = text + "\n\n" + rest[0]["content"]
        return {"model": API_MODEL, "messages": rest, "temperature": 0.2, **kw}
    return {"messages": messages, "temperature": 0.2, "repeat_penalty": 1.1, "dry_multiplier": 0.8,
            "chat_template_kwargs": {"enable_thinking": False}, **kw}


def to_english(question):
    """A Tamil question cannot word-match an English book, so translate it for searching."""
    r = httpx.post(CHAT, headers=HEADERS, timeout=180, json=payload(
        [{"role": "user", "content": f"Translate to English. Reply with the translation only:\n{question}"}],
        max_tokens=80, stream=False))
    r.raise_for_status()
    return r.json()["choices"][0]["message"]["content"]


def lesson_task(lang, level="normal"):
    labels = (("ஒரே வரியில்", "முக்கிய கருத்துகள்", "எடுத்துக்காட்டு", "நினைவில் கொள்க") if lang == "ta"
              else ("In one line", "Key ideas", "Example", "Remember"))
    greeting = "a greeting such as 'சரி'" if lang == "ta" else "'Okay' or 'Here is'"
    size = {"simple": "in under 110 words, with very short sentences and the easiest words, as if for a younger child",
            "detailed": "in under 300 words, with more depth and a clear reason for each idea"}.get(level, "in under 180 words")
    bullets = {"simple": "2 or 3", "detailed": "5 or 6"}.get(level, "3 or 4")
    return (f"Teach the text above to a school student {size}, using exactly this format:\n"
            f"**{labels[0]}:** what it is, in one simple sentence.\n"
            f"**{labels[1]}:** {bullets} bullet points, each explaining one idea in simple words.\n"
            f"**{labels[2]}:** one everyday example that matches the idea exactly.\n"
            f"**{labels[3]}:** one sentence to remember.\n"
            f"Use only facts from the text above. Do not begin with {greeting}.")


def build_message(task, text, lang):
    """One short instruction after the text. Long, multi-part instructions get echoed by small models."""
    reply = ("Write your answer in Tamil script (தமிழில்), in short simple sentences. Keep technical terms such as API in English letters."
             if lang == "ta" else "Write in simple English.")
    return [{"role": "user", "content": f"{text}\n\n{task} {reply}"}]


def prompt(question, passages, lang):
    source = "\n\n".join(f"[Page {p['page']}]\n{clean(p['text'])}" for p in passages)
    return build_message("Answer the question using only the textbook text above. "
                         "If the answer is not there, say so in one sentence. Start with the answer itself, not with 'Okay'.",
                         f"Textbook text:\n{source}\n\nQuestion: {question}", lang)


# ---------- API ----------
@app.get("/api/health")
def health():
    if REMOTE:
        return {"model": True, "name": f"{API_MODEL} (online demo)", "voice": voice.available(), "version": VERSION, "online": True}
    try:
        ok = httpx.get(f"{LLM}/health", timeout=2).status_code == 200
    except httpx.HTTPError:
        ok = False
    try:
        name = (ROOT / "models" / "active.txt").read_text(encoding="utf-8-sig").strip() or "Tamil-LM 2B"
    except OSError:
        name = "Tamil-LM 2B"
    return {"model": ok, "name": name, "voice": voice.available(), "version": VERSION}


@app.post("/api/documents")
def upload(subject: str = "", file: UploadFile = File(...)):
    raw = file.file.read(MAX_BYTES + 1)
    if len(raw) > MAX_BYTES:
        raise HTTPException(413, "PDF is larger than 60 MB")
    if not raw.startswith(b"%PDF"):
        raise HTTPException(400, "Please choose a PDF file")
    doc_id = uuid.uuid4().hex[:12]
    jobs[doc_id] = {"status": "reading", "done": 0, "total": 0, "ocr": 0}
    threading.Thread(target=ingest, args=(doc_id, file.filename, raw, subject), daemon=True).start()
    return {"id": doc_id}


@app.post("/api/stt")
def stt(lang: str = "en", file: UploadFile = File(...)):
    """Spoken question in, text out. Runs on this computer."""
    lang = "ta" if lang == "ta" else "en"
    raw = file.file.read(6 * 1024 * 1024 + 1)
    if len(raw) > 6 * 1024 * 1024:
        raise HTTPException(413, "Recording too large")
    if not voice.available()[lang]:
        raise HTTPException(503, "Voice model not installed")
    try:
        return {"text": voice.transcribe(lang, raw)}
    except ValueError as e:
        raise HTTPException(400, str(e))
    except ImportError:
        raise HTTPException(503, "Voice packages not installed")


@app.get("/api/documents")
def documents():
    out = []
    for p in sorted(DATA.glob("*.json"), key=lambda p: p.stat().st_mtime, reverse=True):
        d = json.loads(p.read_text(encoding="utf-8"))
        out.append({**{k: d[k] for k in ("id", "name", "pages", "ocr")}, "subject": d.get("subject", "other")})
    return out


KURALS = json.loads((Path(__file__).parent / "kural.json").read_text(encoding="utf-8"))
KURAL_NOTES = DATA / "kural_notes.dat"                   # Tamil meanings the model wrote, kept so each is made only once


def kural_notes():
    try:
        return json.loads(KURAL_NOTES.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}


@app.get("/api/kural")
def kural_of_the_day(n: int = 0):
    """One kural per calendar day (the same for everyone), or kural number n."""
    if not 1 <= n <= len(KURALS):
        n = date.today().toordinal() % len(KURALS) + 1
    return {**KURALS[n - 1], "ta_meaning": kural_notes().get(str(n), ""), "date": date.today().isoformat()}


@app.post("/api/kural/meaning")
def kural_meaning(n: int):
    """A short Tamil explanation of the kural, written by the model in simple words."""
    if not 1 <= n <= len(KURALS):
        raise HTTPException(404, "No such kural")
    notes = kural_notes()
    if str(n) in notes:
        return {"ta_meaning": notes[str(n)]}
    k = KURALS[n - 1]
    message = [{"role": "user", "content": f"திருக்குறள்:\n{k['ta'][0]}\n{k['ta'][1]}\n\nEnglish meaning: {k['mean']}\n\n"
                "இந்தத் திருக்குறளின் பொருளை பள்ளி மாணவர்களுக்குப் புரியும்படி எளிய தமிழில் இரண்டு சிறிய வாக்கியங்களில் எழுதுங்கள். "
                "விளக்கத்தை மட்டும் எழுதுங்கள்."}]
    try:
        text = " ".join(llm_messages(message, 220).split()).strip(" *_")
    except httpx.HTTPError:
        raise HTTPException(503, "The model is not responding.")
    if len(text) < 10 or not TAMIL.search(text):
        raise HTTPException(502, "Could not write the meaning")
    notes[str(n)] = text
    KURAL_NOTES.write_text(json.dumps(notes, ensure_ascii=False), encoding="utf-8")
    return {"ta_meaning": text}


@app.get("/api/subjects")
def list_subjects():
    return {"custom": custom_subjects()}


@app.post("/api/subjects")
def add_subject(name: str):
    name = " ".join(name.split())[:30]
    mine = custom_subjects()
    if len(name) < 2:
        raise HTTPException(400, "Type a subject name")
    if name.lower() in [x.lower() for x in mine] + list(SUBJECTS) or len(mine) >= 20:
        raise HTTPException(400, "This subject already exists")
    SUBJECT_FILE.write_text("\n".join(mine + [name]), encoding="utf-8")
    return {"custom": mine + [name]}


@app.delete("/api/subjects")
def remove_subject(name: str):
    mine = custom_subjects()
    if name not in mine:
        raise HTTPException(404, "Unknown subject")
    SUBJECT_FILE.write_text("\n".join(x for x in mine if x != name), encoding="utf-8")
    for p in DATA.glob("*.json"):                        # books in it move to "other"
        d = json.loads(p.read_text(encoding="utf-8"))
        if d.get("subject") == name:
            d["subject"] = "other"
            p.write_text(json.dumps(d, ensure_ascii=False), encoding="utf-8")
    return {"custom": [x for x in mine if x != name]}


@app.patch("/api/documents/{doc_id}")
def set_subject(doc_id: str, subject: str):
    doc = load(doc_id)
    if not valid_subject(subject):
        raise HTTPException(400, "Unknown subject")
    doc["subject"] = subject
    (DATA / f"{doc_id}.json").write_text(json.dumps(doc, ensure_ascii=False), encoding="utf-8")
    return {"ok": True}


@app.get("/api/documents/{doc_id}/status")
def status(doc_id: str):
    if doc_id in jobs:
        return jobs[doc_id]
    load(doc_id)
    return {"status": "ready"}


@app.delete("/api/documents/{doc_id}")
def delete(doc_id: str):
    load(doc_id)
    (DATA / f"{doc_id}.json").unlink()
    return {"ok": True}


# ---------- roadmap, summary, lessons ----------
def page_lines(doc):
    """Opening lines of every page (the first passage of a page starts at its top)."""
    pages = {}
    for c in doc["chunks"]:
        pages.setdefault(c["page"], [l.strip(" •●○■-*") for l in c["text"].splitlines()])
    return pages


NAMES = {"abstract", "introduction", "background", "related work", "literature review", "methods", "methodology",
         "materials and methods", "dataset", "experiments", "results", "discussion", "conclusion", "conclusions",
         "future work"}
NUMBERED = re.compile(r"^(?:\d{1,2}|[IVX]{1,4})[.)]?\s+[A-Za-z][^.]{2,70}$")


def section_topics(doc):
    """Papers: use the numbered or well-known section headings (Introduction, Methods, ...)."""
    heads = {int(n): h for n, h in doc.get("heads", {}).items()}
    marks = []
    for n in sorted(heads):
        for h in heads[n]:
            clean = re.sub(r"^(?:\d{1,2}|[IVX]{1,4})[.)]?\s+", "", h).strip()
            if NUMBERED.match(h) or h.lower() in NAMES:
                if clean.lower() in ("references", "bibliography", "acknowledgements", "acknowledgments"):
                    return marks_to_topics(marks, n, heads)
                marks.append((n, clean.title() if clean.isupper() else clean))
    return marks_to_topics(marks, max(heads, default=0), heads)


def marks_to_topics(marks, last, heads):
    if len(marks) < 3:
        return []
    out = []
    for i, (n, title) in enumerate(marks):
        end = marks[i + 1][0] if i + 1 < len(marks) else last
        out.append({"title": title, "pages": list(range(n, max(n, end) + 1))})
    return out


def topics(doc, limit=80):
    if doc.get("chapters"):
        return [{**s, "chapter": i, "chapter_title": c["title"]}
                for i, c in enumerate(doc["chapters"]) for s in c["sections"]]
    sections = section_topics(doc)
    if sections:
        return sections[:limit]
    """Topics come from page headings, so they never depend on the model inventing them."""
    pages = page_lines(doc)
    counts = Counter(l for lines in pages.values() for l in set(lines))
    repeated = {l for l, n in counts.items() if len(pages) > 5 and n > len(pages) * .3}
    found = []
    for number, lines in pages.items():
        if sum(len(l) for l in lines) < 120:          # covers and divider pages
            continue
        title = next((l for l in lines[:8] if not any(r.startswith(l) for r in repeated) and 5 <= len(l) <= 80
                      and sum(c.isalpha() for c in l) >= 4), f"Page {number}")
        if found and found[-1]["title"].lower() == title.lower():
            found[-1]["pages"].append(number)
        else:
            found.append({"title": title, "pages": [number]})
    noise = repeated_lines(doc)
    real = [t for t in found if len(topic_text(doc, t, 3500, noise)) >= 250]
    found = real or found
    names = {t["title"].lower() for t in found}

    def front_matter(t):
        text = topic_text(doc, t, 3500, noise)
        listed = sum(1 for l in text.splitlines() if l.strip().lower() in names and l.strip().lower() != t["title"].lower())
        return bool(re.search(r"copyright notice|any redistribution|table of contents", text, re.I)) or listed >= 5

    found = [t for t in found if not front_matter(t)] or found
    if len(found) <= limit:
        return found
    size = math.ceil(len(found) / limit)               # very long books only: group neighbours
    return [{"title": g[0]["title"] + (" …" if len(g) > 1 else ""), "pages": [n for t in g for n in t["pages"]]}
            for g in (found[i:i + size] for i in range(0, len(found), size))]


def page_body(doc, n, overlap=150):
    """A page's text with the chunk overlap removed, so nothing is repeated or cut in the middle of a word."""
    pieces = [c["text"] for c in doc["chunks"] if c["page"] == n]
    return (pieces[0] + "".join(x[overlap:] for x in pieces[1:])) if pieces else ""


def topic_text(doc, topic, budget=3500, noise=None):
    """Share the space fairly so that later pages of a topic are not left out."""
    share = budget // len(topic["pages"])
    noise = repeated_lines(doc) if noise is None else noise
    out = []
    for n in topic["pages"]:
        text = page_body(doc, n)
        # begin at this section's heading and stop at the next one
        if n == topic["pages"][-1] and topic.get("end") and topic["end"] in text:
            cut = text.find(topic["end"])
            text = text[:cut]
        if n == topic["pages"][0] and topic.get("start") and topic["start"] in text:
            text = text[text.find(topic["start"]):]
        out.append("\n".join(l for l in clean(text).splitlines() if l.strip() not in noise)[:share])
    return "\n\n".join(out)


def generate(system, user, lang, max_tokens, save=None):
    """Stream the model's reply; keep the finished text so it loads instantly next time."""

    def stream():
        def line(**kw):
            return json.dumps(kw, ensure_ascii=False) + "\n"
        whole, finished = "", False
        try:
            messages = build_message(system, user, lang)
            with httpx.stream("POST", CHAT, headers=HEADERS, timeout=600,
                              json=payload(messages, max_tokens=max_tokens, stream=True)) as r:
                r.raise_for_status()
                for row in r.iter_lines():
                    if row == "data: [DONE]":
                        finished = True
                    elif row.startswith("data: "):
                        choices = json.loads(row[6:]).get("choices") or [{}]
                        piece = choices[0].get("delta", {}).get("content")
                        if piece:
                            whole += piece
                            yield line(text=piece)
            if finished and whole and save:
                save(whole)
        except httpx.HTTPError:
            yield line(error="The model is not responding. Is the model window (llama-server) still open?")

    return StreamingResponse(stream(), media_type="application/x-ndjson")


def cached(doc_id, key, lang, system, user, max_tokens):
    doc = load(doc_id)
    name = f"v8{key}-{lang}"
    if name in doc.get("cache", {}):
        text = json.dumps({"text": doc["cache"][name]}, ensure_ascii=False) + "\n"
        return StreamingResponse(iter([text]), media_type="application/x-ndjson")

    def save(text):
        fresh = load(doc_id)
        fresh.setdefault("cache", {})[name] = text
        (DATA / f"{doc_id}.json").write_text(json.dumps(fresh, ensure_ascii=False), encoding="utf-8")

    return generate(system, user, lang, max_tokens, save)


def llm_messages(messages, max_tokens):
    r = httpx.post(CHAT, headers=HEADERS, timeout=600, json=payload(messages, max_tokens=max_tokens, stream=False))
    r.raise_for_status()
    return r.json()["choices"][0]["message"]["content"]


def llm_once(system, user, max_tokens):
    r = httpx.post(CHAT, headers=HEADERS, timeout=600, json=payload(
        [{"role": "system", "content": system}, {"role": "user", "content": user}],
        max_tokens=max_tokens, stream=False))
    r.raise_for_status()
    return r.json()["choices"][0]["message"]["content"]


@app.post("/api/documents/{doc_id}/titles")
def titles(doc_id: str, lang: str = "en"):
    """Topic names in the student's language. Eight are translated per call and remembered, so the page can
    show names as they arrive (the X-Done header says when every name is ready)."""
    doc = load(doc_id)
    lang = "ta" if lang == "ta" else "en"
    chapter_names = [c["title"] for c in doc.get("chapters", [])]
    original = [t["title"] for t in topics(doc)] + chapter_names
    share = tamil_share(" ".join(original))
    if not original or (lang == "ta" and share > .5) or (lang == "en" and share < .15):
        return JSONResponse(original, headers={"X-Done": "1"})
    name = f"v6titles-{lang}"
    memo = dict(doc.get("cache", {}).get(name, {}))
    wanted = [h for h in dict.fromkeys(chapter_names + original) if h not in memo and h not in memo.get("__failed__", [])]
    target = "Tamil" if lang == "ta" else "English"
    batch = wanted[:8]
    if batch:
        try:
            text = llm_once(f"Translate each numbered heading into {target}"
                            + (" (write it in Tamil script, even names of people and places)" if lang == "ta" else "")
                            + ". Keep the numbering, one heading per line. Keep technical names such as YOLO or CLAHE unchanged. "
                            "Reply with the list only.",
                            "\n".join(f"{i + 1}. {h}" for i, h in enumerate(batch)), 130 * len(batch) + 100)
        except httpx.HTTPError:
            raise HTTPException(503, "The model is not responding.")
        found = {int(m.group(1)): m.group(2).strip(" *_") for m in re.finditer(r"^\s*(\d+)[.)]\s*(.+)$", text, re.M)}
        failed = list(memo.get("__failed__", []))
        for i, h in enumerate(batch):
            got = found.get(i + 1)
            if got and (lang != "ta" or TAMIL.search(got)):
                memo[h] = got
            else:
                failed.append(h)                      # leave in the original language rather than retry forever
        memo["__failed__"] = failed
        fresh = load(doc_id)
        fresh.setdefault("cache", {})[name] = memo
        (DATA / f"{doc_id}.json").write_text(json.dumps(fresh, ensure_ascii=False), encoding="utf-8")
    done = len(wanted) <= 8
    return JSONResponse([memo.get(h, h) for h in original], headers={"X-Done": "1" if done else "0"})


@app.get("/api/documents/{doc_id}/roadmap")
def roadmap(doc_id: str):
    return topics(load(doc_id))


@app.post("/api/documents/{doc_id}/summary")
def summary(doc_id: str, lang: str = "en"):
    doc = load(doc_id)
    all_topics = topics(doc)
    abstract = next((t for t in all_topics if t["title"].lower() == "abstract"), None)
    if abstract:
        system = "Explain in 4 short sentences what this research paper is about, using only the text above."
        user = "Abstract:\n" + topic_text(doc, abstract, 2500)
    else:
        system = "Using only the topic names above, say in 3 short sentences what this book covers."
        user = "Topic names:\n" + "\n".join(f"- {n}" for n in dict.fromkeys(t.get("chapter_title") or t["title"] for t in all_topics))[:2500]
    lang = "ta" if lang == "ta" else "en"
    name = f"v9summary-{lang}"
    if name not in doc.get("cache", {}):
        rule = (" Write ONLY the summary itself, in Tamil script only. No introduction, no English, no transliteration, no notes, no labels."
                if lang == "ta" else " Write ONLY the summary itself. No introduction, no notes, no labels.")
        text = llm_once(system + rule, user, 400)
        keep = []
        for line in text.splitlines():
            l = line.strip()
            if not l or re.match(r"(?i)^(here|note|transliteration|summary|சுருக்கம்)\b.*[:：]\s*$", l) or re.match(r"(?i)^(note|transliteration)\b", l):
                continue
            if lang == "ta" and tamil_share(l) < .5:
                continue
            keep.append(l)
        text = " ".join(keep).strip()
        if not text or (lang == "ta" and tamil_share(text) < .5):
            raise HTTPException(502, "The model did not return a usable summary. Please try again.")
        fresh = load(doc_id); fresh.setdefault("cache", {})[name] = text
        (DATA / f"{doc_id}.json").write_text(json.dumps(fresh, ensure_ascii=False), encoding="utf-8")
    else:
        text = doc["cache"][name]
    return StreamingResponse(iter([json.dumps({"text": text}, ensure_ascii=False) + "\n"]), media_type="application/x-ndjson")


def parse_quiz(text):
    """Turn the model's Q1:/A)/Answer:/Why: lines into questions; anything malformed is dropped."""
    out = []
    for block in re.split(r"(?m)^[\s*_#]*Q\d+[\s*_]*[:.)][\s*_]*", text)[1:]:
        q, opts, answer, why = [], {}, None, ""
        for raw in block.splitlines():
            line = raw.strip()
            if not line:
                continue
            m = re.match(r"^[\s*_]*([ABC])[\s*_]*[).:][\s*_]*(.+)$", line)
            if m:
                opts[m.group(1)] = m.group(2).strip(" *_")
                continue
            m = re.match(r"^[\s*_]*Answer[\s*_]*[:\-][\s*_]*\(?([ABC])", line, re.I)
            if m:
                answer = m.group(1).upper()
                continue
            m = re.match(r"^[\s*_]*Why[\s*_]*[:\-][\s*_]*(.+)$", line, re.I)
            if m:
                why = m.group(1).strip(" *_")
                continue
            if not opts and answer is None:
                q.append(line.strip(" *_"))
        if q and len(opts) == 3 and answer in opts and len(set(opts.values())) == 3:
            options = [opts["A"], opts["B"], opts["C"]]
            right = opts[answer]
            random.shuffle(options)                       # models like to put the answer first
            out.append({"q": " ".join(q), "options": options, "answer": options.index(right), "why": why})
    return out


@app.post("/api/documents/{doc_id}/quiz/{index}")
def quiz(doc_id: str, index: int, lang: str = "en", recall: bool = False):
    doc = load(doc_id)
    lang = "ta" if lang == "ta" else "en"
    all_topics = topics(doc)
    if not 0 <= index < len(all_topics):
        raise HTTPException(404, "Topic not found")
    count = 5 if recall else 3
    name = f"v8quiz{index}-{lang}"
    if not recall and name in doc.get("cache", {}):          # recall quizzes are made fresh each time
        return doc["cache"][name]
    body = topic_text(doc, all_topics[index])
    if len(body) < 250:
        raise HTTPException(400, "Not enough text for a quiz")
    extra = (" Write the questions, options and explanations in simple Tamil, but keep the labels Q1:, A), B), C), "
             "Answer: and Why: exactly as shown, and keep technical terms in English letters." if lang == "ta" else "")
    message = [{"role": "user", "content": f"Topic: {all_topics[index]['title']}\n\nTextbook text:\n{body}\n\n"
                f"Write exactly {count} multiple-choice questions that "
                + ("test whether a student who studied this topic earlier can still recall its key facts. Cover different parts of the text. " if recall else "check whether a school student understood the text above. ")
                + "Each question must be answerable from the text, with one correct option and two clearly wrong ones. "
                "Use exactly this format and nothing else:\nQ1: <question>\nA) <option>\nB) <option>\nC) <option>\n"
                "Answer: <A, B or C>\nWhy: <one short sentence>\n\n(then " + ("Q2 to Q5" if recall else "Q2 and Q3") + " the same way)." + extra}]
    questions = []
    for _ in range(2):                                    # one retry if the format goes wrong
        try:
            questions = parse_quiz(llm_messages(message, 1400 if recall else 800))
        except httpx.HTTPError:
            raise HTTPException(503, "The model is not responding.")
        if len(questions) == count:
            break
    if len(questions) < 2:
        raise HTTPException(502, "Could not make a quiz")
    if recall:
        return questions
    fresh = load(doc_id)
    fresh.setdefault("cache", {})[name] = questions
    (DATA / f"{doc_id}.json").write_text(json.dumps(fresh, ensure_ascii=False), encoding="utf-8")
    return questions


def key_points(text):
    """Whole sentences from the book. PDF line breaks are joined first, so nothing is cut in the middle."""
    text = "\n".join(l for l in text.splitlines() if not re.match(r"\s*(Figure|Fig\.|Table)\s*\d", l))
    flat = re.sub(r"(\w)-\n(\w)", r"\1\2", text)
    flat = re.sub(r"\s*\n\s*", " ", flat)
    out = []
    for s in re.split(r"(?<=[.!?।])\s+(?=[A-Z0-9\u0B80-\u0BFF(])", flat):
        s = s.strip(" •●○■-*\t")
        letters = sum(c.isalpha() for c in s)
        digits = sum(c.isdigit() for c in s)
        if (45 <= len(s) <= 220 and s[-1] in ".!?।" and len(s.split()) >= 6 and letters > 0.6 * len(s)
                and digits < 0.12 * len(s) and not re.match(r"(Figure|Fig\.|Table|Source|Copyright|Page)\b", s) and s not in out):
            out.append(s)
    if len(out) > 6:                                        # spread over the whole topic, not just its start
        out = [out[round(i * (len(out) - 1) / 5)] for i in range(6)]
    return out


def parse_descriptive(text):
    out = []
    for block in re.split(r"(?m)^[\s*_#]*Q\d+[\s*_]*[:.)][\s*_]*", text)[1:]:
        m = re.search(r"(?is)^(.*?)\n[\s*_]*Ideal[\s*_]*(?:answer)?[\s*_]*[:\-][\s*_]*(.+)$", block.strip())
        if m and len(m.group(1).strip()) > 8 and len(m.group(2).strip()) > 8:
            out.append({"q": " ".join(m.group(1).split()).strip(" *_"), "ideal": " ".join(m.group(2).split()).strip(" *_")})
    return out


@app.post("/api/documents/{doc_id}/written/{index}")
def written(doc_id: str, index: int, lang: str = "en"):
    """Three questions that need a short written or spoken answer, each with the book's ideal answer."""
    doc = load(doc_id)
    lang = "ta" if lang == "ta" else "en"
    all_topics = topics(doc)
    if not 0 <= index < len(all_topics):
        raise HTTPException(404, "Topic not found")
    name = f"v8written{index}-{lang}"
    if name in doc.get("cache", {}):
        return doc["cache"][name]
    body = topic_text(doc, all_topics[index])
    if len(body) < 250:
        raise HTTPException(400, "Not enough text for a quiz")
    extra = (" Write the questions and ideal answers in simple Tamil, but keep the labels Q1: and Ideal: exactly as shown."
             if lang == "ta" else "")
    message = [{"role": "user", "content": f"Topic: {all_topics[index]['title']}\n\nTextbook text:\n{body}\n\n"
                "Write exactly 3 short-answer questions that check whether a school student understood the text above "
                "(for example why, how or explain-in-your-own-words questions). Each must be answerable from the text. "
                "Use exactly this format and nothing else:\nQ1: <question>\nIdeal: <the ideal answer in one or two sentences>\n\n"
                "(then Q2 and Q3 the same way)." + extra}]
    questions = []
    for _ in range(2):
        try:
            questions = parse_descriptive(llm_messages(message, 800))
        except httpx.HTTPError:
            raise HTTPException(503, "The model is not responding.")
        if len(questions) == 3:
            break
    if not questions:
        raise HTTPException(502, "Could not make questions")
    fresh = load(doc_id)
    fresh.setdefault("cache", {})[name] = questions
    (DATA / f"{doc_id}.json").write_text(json.dumps(fresh, ensure_ascii=False), encoding="utf-8")
    return questions


class Check(BaseModel):
    question: str
    ideal: str
    answer: str
    lang: str = "en"


@app.post("/api/evaluate")
def evaluate(c: Check):
    """Marks a typed or spoken answer against the book's ideal answer and explains what was missing."""
    answer = c.answer.strip()[:800]
    if not answer:
        raise HTTPException(400, "Write or say an answer first")
    lang = "ta" if c.lang == "ta" else "en"
    extra = " Write the feedback in simple Tamil, but keep the labels Score: and Feedback: as shown." if lang == "ta" else ""
    message = [{"role": "user", "content": f"Question: {c.question[:400]}\nIdeal answer from the book: {c.ideal[:600]}\n"
                f"Student's answer: {answer}\n\nMark the student's answer for meaning, not exact words. "
                "Score 2 if it is correct, 1 if it is partly correct, 0 if it is wrong or off the topic. "
                "Use exactly this format and nothing else:\nScore: <0, 1 or 2>\nFeedback: <two short sentences: what was good, "
                "and what was missing or wrong, speaking to the student>" + extra}]
    try:
        reply = llm_messages(message, 200)
    except httpx.HTTPError:
        raise HTTPException(503, "The model is not responding.")
    m = re.search(r"Score[\s*_]*[:\-][\s*_]*([012])", reply)
    f = re.search(r"(?is)Feedback[\s*_]*[:\-][\s*_]*(.+)", reply)
    if not m:
        raise HTTPException(502, "Could not mark this answer")
    return {"score": int(m.group(1)), "feedback": " ".join(f.group(1).split()).strip(" *_") if f else ""}


@app.post("/api/documents/{doc_id}/points/{index}")
def points_translated(doc_id: str, index: int):
    """The key sentences from the book, put into simple Tamil (kept on disk after the first time)."""
    doc = load(doc_id)
    all_topics = topics(doc)
    if not 0 <= index < len(all_topics):
        raise HTTPException(404, "Topic not found")
    english = key_points(topic_text(doc, all_topics[index], 2500))
    name = f"v8points{index}-ta"
    if name in doc.get("cache", {}):
        return doc["cache"][name]
    todo = [i for i, x in enumerate(english) if not TAMIL.search(x)]      # sentences already in Tamil stay as they are
    out = list(english)
    if todo:
        numbered = "\n".join(f"{n + 1}. {english[i]}" for n, i in enumerate(todo))
        message = [{"role": "user", "content": f"{numbered}\n\nTranslate each numbered sentence above into simple Tamil script (தமிழ்). "
                    "Keep technical terms, names and numbers in English letters. Give exactly the same numbering, one line each, and nothing else."}]
        try:
            reply = llm_messages(message, 900)
        except httpx.HTTPError:
            raise HTTPException(503, "The model is not responding.")
        got = {int(m.group(1)): m.group(2).strip(" *_") for m in re.finditer(r"(?m)^[\s*_-]*(\d+)[\s*_]*[.):][\s*_]*(.+)$", reply) if TAMIL.search(m.group(2))}
        if len(got) < len(todo):                              # numbering lost: use the Tamil lines in order
            lines = [re.sub(r"^[\s*_\-\d.):]+", "", l).strip(" *_") for l in reply.splitlines() if TAMIL.search(l)]
            if len(lines) == len(todo):
                got = {n + 1: l for n, l in enumerate(lines)}
        for n, i in enumerate(todo):
            out[i] = got.get(n + 1, english[i])
        if not got:
            return english                                   # translation failed: show the English, and try again next time
    fresh = load(doc_id)
    fresh.setdefault("cache", {})[name] = out
    (DATA / f"{doc_id}.json").write_text(json.dumps(fresh, ensure_ascii=False), encoding="utf-8")
    return out


@app.get("/api/documents/{doc_id}/source/{index}")
def source(doc_id: str, index: int):
    """The book's own words for a topic, so a student can check the lesson."""
    doc = load(doc_id)
    all_topics = topics(doc)
    if not 0 <= index < len(all_topics):
        raise HTTPException(404, "Topic not found")
    text = topic_text(doc, all_topics[index], 2500)
    return {"text": text, "points": key_points(text)}


@app.post("/api/documents/{doc_id}/lesson/{index}")
def lesson(doc_id: str, index: int, lang: str = "en", level: str = "normal"):
    level = level if level in ("simple", "detailed") else "normal"
    doc = load(doc_id)
    all_topics = topics(doc)
    if not 0 <= index < len(all_topics):
        raise HTTPException(404, "Topic not found")
    t = all_topics[index]
    body = topic_text(doc, t)
    if len(body) < 250:
        note = ("இந்தத் தலைப்பில் போதுமான எழுத்து இல்லை (தலைப்புப் பக்கமாக இருக்கலாம்). அடுத்த தலைப்புக்குச் செல்லுங்கள்."
                if lang == "ta" else "This part of the book has too little text to teach from (it may be a title page). Try the next topic.")
        return StreamingResponse(iter([json.dumps({"text": note}, ensure_ascii=False) + "\n"]), media_type="application/x-ndjson")
    return cached(doc_id, f"lesson{index}" + ("" if level == "normal" else level), "ta" if lang == "ta" else "en",
                  lesson_task("ta" if lang == "ta" else "en", level),
                  f"Topic: {t['title']}\n\nTextbook text:\n{body}", 1100 if level == "detailed" else 750)


class Ask(BaseModel):
    doc_id: str
    question: str
    lang: str = "auto"                  # auto | ta | en


@app.post("/api/ask")
def ask(a: Ask):
    question = a.question.strip()[:600]
    if not question:
        raise HTTPException(400, "Type a question")
    doc = load(a.doc_id)
    lang = a.lang if a.lang in ("ta", "en") else ("ta" if TAMIL.search(question) else "en")

    def stream():
        def line(**kw):
            return json.dumps(kw, ensure_ascii=False) + "\n"
        try:
            query = question
            if TAMIL.search(question) and tamil_share(" ".join(c["text"] for c in doc["chunks"])) < 0.15:
                query = question + " " + to_english(question)
            passages = search(doc["chunks"], query)
            if not passages:
                yield line(text="இந்தப் புத்தகத்தில் இதைக் கண்டுபிடிக்க முடியவில்லை." if lang == "ta"
                           else "I could not find this in the book. Try using words from the chapter.")
                return
            yield line(sources=passages)
            with httpx.stream("POST", CHAT, headers=HEADERS, timeout=600,
                              json=payload(prompt(question, passages, lang), max_tokens=500, stream=True)) as r:
                r.raise_for_status()
                for row in r.iter_lines():
                    if row.startswith("data: ") and row != "data: [DONE]":
                        choices = json.loads(row[6:]).get("choices") or [{}]
                        piece = choices[0].get("delta", {}).get("content")
                        if piece:
                            yield line(text=piece)
        except httpx.HTTPError:
            yield line(error="The model is not responding. Is the model window (llama-server) still open?")

    return StreamingResponse(stream(), media_type="application/x-ndjson")


if (ROOT / "web" / "dist").exists():
    app.mount("/", StaticFiles(directory=ROOT / "web" / "dist", html=True), name="web")
