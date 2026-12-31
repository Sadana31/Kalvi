"""Runs the same lessons through every model in models\\ and writes compare-report.txt."""
import importlib.util, json, subprocess, sys, time, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("kalvi_app", ROOT / "backend" / "app.py")
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)
PORT = 8090


def call(path, body=None, timeout=900):
    request = urllib.request.Request(f"http://127.0.0.1:{PORT}{path}", json.dumps(body).encode() if body else None,
                                     {"Content-Type": "application/json"})
    with urllib.request.urlopen(request, timeout=timeout) as r:
        return json.load(r)


docs = sorted((ROOT / "data").glob("*.json"), key=lambda p: p.stat().st_mtime)
if not docs:
    sys.exit("Upload a book in KALVI first, close KALVI, then run this again.")
doc = json.loads(docs[-1].read_text(encoding="utf-8"))
good = [t for t in app.topics(doc) if len(app.topic_text(doc, t)) >= 800]
picks = [good[len(good) // 3], good[2 * len(good) // 3]] if len(good) >= 2 else good[:2]
models = [m for m in sorted((ROOT / "models").glob("*.gguf")) if m.name != "model.gguf"] or [ROOT / "models" / "model.gguf"]

report = [f"Book: {doc['name']}", f"Models tried: {', '.join(m.name for m in models)}", ""]
for model in models:
    print("Starting", model.name, "...")
    server = subprocess.Popen(["llama-server", "-m", str(model), "--host", "127.0.0.1", "--port", str(PORT), "-c", "4096", "--jinja"],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    try:
        for _ in range(150):                                   # up to 5 minutes to load
            try:
                call("/health", timeout=3)
                break
            except Exception:
                time.sleep(2)
        else:
            report += [f"##### {model.name}: did not start", ""]
            continue
        for topic in picks:
            body = app.topic_text(doc, topic)
            for lang in ("en", "ta"):
                print(" ", model.name, topic["title"][:40], lang)
                started = time.time()
                try:
                    out = call("/v1/chat/completions", app.payload(app.build_message(app.lesson_task(lang), f"Topic: {topic['title']}\n\nTextbook text:\n{body}", lang),
                                                                  max_tokens=350, stream=False))
                    answer = out["choices"][0]["message"]["content"].strip()
                    seconds = time.time() - started
                    speed = out.get("usage", {}).get("completion_tokens", 0) / seconds
                    note = f"{seconds:.0f} s, {speed:.1f} tokens/s"
                except Exception as e:
                    answer, note = f"ERROR: {e}", "-"
                report += [f"##### MODEL {model.name} | TOPIC {topic['title']} | LANGUAGE {lang} | {note}",
                           "BOOK TEXT (first 300 characters): " + body[:300].replace("\n", " "), "LESSON:", answer, ""]
    finally:
        server.terminate()
(ROOT / "compare-report.txt").write_text("\n".join(report), encoding="utf-8")
print("Done. Open compare-report.txt")
