"""Offline speech-to-text with faster-whisper. Models live in models/stt-<language>."""
import io, shutil, threading, wave
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
_models, _lock = {}, threading.Lock()


def folder(lang):
    return ROOT / "models" / f"stt-{lang}"


def available():
    return {lang: (folder(lang) / "model.bin").exists() for lang in ("ta", "en")}


def load(lang):
    with _lock:
        if lang not in _models:
            from faster_whisper import WhisperModel
            here = folder(lang)
            # Fine-tuned exports often leave out tokenizer.json, and without it the library tries the internet.
            # Every whisper-small model shares one vocabulary, so the English model's copy is correct.
            if not (here / "tokenizer.json").exists() and (folder("en") / "tokenizer.json").exists():
                shutil.copy(folder("en") / "tokenizer.json", here / "tokenizer.json")
            _models[lang] = WhisperModel(str(here), device="cpu", compute_type="int8", cpu_threads=4, local_files_only=True)
        return _models[lang]


def read_wav(raw):
    import numpy as np
    try:
        with wave.open(io.BytesIO(raw)) as w:
            if (w.getnchannels(), w.getsampwidth(), w.getframerate()) != (1, 2, 16000):
                raise ValueError("The recording must be 16 kHz mono")
            frames = w.readframes(w.getnframes())
    except (wave.Error, EOFError):
        raise ValueError("This is not a valid recording")
    audio = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    if len(audio) > 16000 * 60:
        raise ValueError("The recording is longer than 60 seconds")
    return audio


def transcribe(lang, raw):
    audio = read_wav(raw)
    if len(audio) < 8000:                      # under half a second
        return ""
    segments, _ = load(lang).transcribe(audio, language=lang, beam_size=5, vad_filter=True,
                                        condition_on_previous_text=False)
    return " ".join(s.text.strip() for s in segments).strip()
