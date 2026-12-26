#!/home/agywork/.local/reels-venv/bin/python
"""
Универсальный аудио/субтитровый CLI для конвейера Instagram Reels «Сферы»:
  1. sfx        — генерирует royalty-free банк звуковых акцентов (whoosh, impact, stamp, tick) и фоновый пульс 116 BPM
  2. tts        — озвучивает текст сценария (edge-tts, ru-RU-DmitryNeural) и сохраняет voice.mp3 + пословные метки words.json
  3. transcribe — распознаёт живое видео/голос через faster-whisper (word_timestamps=True) + находит паузы > 0.30с
  4. ass        — собирает динамические ASS-субтитры (1080x1920, Manrope, подсветка цифр и акцентов #FF5A1F)
"""
import argparse
import asyncio
import json
import math
import os
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parents[2]


def gen_sfx_pack(out_dir: Path):
    out_dir.mkdir(parents=True, exist_ok=True)
    sr = 48000

    # 1. Whoosh (переход между планами, 0.26s)
    t = np.linspace(0, 0.26, int(sr * 0.26), endpoint=False)
    rng = np.random.default_rng(42)
    noise = rng.normal(0, 1, len(t))
    env = np.sin(np.pi * (t / 0.26)) ** 2.2
    sweep = np.sin(2 * np.pi * (160 + 620 * (t / 0.26) ** 1.6) * t)
    whoosh = (0.35 * noise + 0.45 * sweep) * env * 0.45
    sf.write(out_dir / "whoosh.wav", np.column_stack([whoosh, whoosh]), sr)

    # 2. Impact / Thud (акцент хука 0.0с и ключевой цифры, 0.38s)
    t = np.linspace(0, 0.38, int(sr * 0.38), endpoint=False)
    freq = 130 * np.exp(-9 * t) + 42
    thud = np.sin(2 * np.pi * np.cumsum(freq) / sr) * np.exp(-7.5 * t) * 0.65
    sf.write(out_dir / "impact.wav", np.column_stack([thud, thud]), sr)

    # 3. Stamp (печать / штамп документа ГПЗУ/РНС, 0.18s)
    t = np.linspace(0, 0.18, int(sr * 0.18), endpoint=False)
    click = (rng.normal(0, 0.6, len(t)) * np.exp(-38 * t)) + (np.sin(2 * np.pi * 190 * t) * np.exp(-22 * t))
    stamp = np.clip(click * 0.55, -0.9, 0.9)
    sf.write(out_dir / "stamp.wav", np.column_stack([stamp, stamp]), sr)

    # 4. Фоновый минималистичный инженерный пульс (116 BPM, 40s loop-friendly)
    dur = 40.0
    t = np.linspace(0, dur, int(sr * dur), endpoint=False)
    beat_len = 60.0 / 116.0
    phase = (t % beat_len) / beat_len
    kick = np.sin(2 * np.pi * (88 * np.exp(-12 * phase) + 46) * (phase * beat_len)) * np.exp(-8.5 * phase) * 0.28
    pad = (0.10 * np.sin(2 * np.pi * 110 * t) + 0.07 * np.sin(2 * np.pi * 164.81 * t)) * (0.75 + 0.25 * np.sin(2 * np.pi * 0.25 * t))
    bed = np.clip(kick + pad, -0.85, 0.85)
    sf.write(out_dir / "sfera-pulse-bed.wav", np.column_stack([bed, bed]), sr)
    print(f"SFX pack ready in {out_dir}")


async def run_tts(text: str, out_audio: Path, out_words: Path, voice: str, rate: str):
    import edge_tts

    out_audio.parent.mkdir(parents=True, exist_ok=True)
    comm = edge_tts.Communicate(text, voice=voice, rate=rate, boundary="WordBoundary")
    words = []
    audio_chunks = bytearray()
    async for chunk in comm.stream():
        if chunk["type"] == "audio":
            audio_chunks.extend(chunk["data"])
        elif chunk["type"] == "WordBoundary":
            st = round(chunk["offset"] / 10_000_000, 3)
            du = round(chunk["duration"] / 10_000_000, 3)
            words.append({"word": chunk["text"], "start": st, "end": round(st + max(du, 0.08), 3)})
    out_audio.write_bytes(bytes(audio_chunks))
    out_words.write_text(json.dumps({"words": words}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"TTS saved: {out_audio} ({len(words)} words -> {out_words})")


def run_transcribe(audio_path: Path, out_words: Path, model_size: str):
    import librosa
    from faster_whisper import WhisperModel

    y16, _ = librosa.load(str(audio_path), sr=16000, mono=True)
    model = WhisperModel(model_size, device="cpu", compute_type="int8")
    segments, _ = model.transcribe(y16, language="ru", word_timestamps=True, vad_filter=False)
    words = []
    pauses = []
    prev_end = 0.0
    for seg in segments:
        for w in (seg.words or []):
            token = w.word.strip()
            if not token:
                continue
            gap = round(w.start - prev_end, 3)
            if prev_end > 0 and gap > 0.30:
                pauses.append({"start": round(prev_end, 3), "end": round(w.start, 3), "duration": gap})
            words.append({"word": token, "start": round(w.start, 3), "end": round(w.end, 3)})
            prev_end = w.end
    out_words.parent.mkdir(parents=True, exist_ok=True)
    out_words.write_text(json.dumps({"words": words, "dead_air_pauses": pauses}, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Transcribed {len(words)} words, {len(pauses)} dead-air pauses (>0.30s) -> {out_words}")


def fmt_ass_time(sec: float) -> str:
    sec = max(0.0, sec)
    h = int(sec // 3600)
    m = int((sec % 3600) // 60)
    s = int(sec % 60)
    cs = int(round((sec - math.floor(sec)) * 100))
    if cs == 100:
        s += 1
        cs = 0
    return f"{h}:{m:02d}:{s:02d}.{cs:02d}"


def build_ass(words_json: Path, out_ass: Path, chunk_size: int = 4):
    data = json.loads(words_json.read_text(encoding="utf-8"))
    words = data.get("words", [])
    header = """[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: SferaSub,Manrope,52,&H00FFFFFF,&H001F5AFF,&H000E131F,&H960E131F,-1,0,0,0,100,100,0,0,1,5,2,2,72,132,425,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    # Группируем по 3-5 слов и подсвечиваем активное слово (а цифры/₽/м² выделяем ярче)
    chunks = []
    cur = []
    for w in words:
        cur.append(w)
        if len(cur) >= chunk_size or re.search(r"[.!?…]$", w["word"]):
            chunks.append(cur)
            cur = []
    if cur:
        chunks.append(cur)

    events = []
    for ch in chunks:
        for idx, active in enumerate(ch):
            st = active["start"]
            en = ch[idx + 1]["start"] if idx + 1 < len(ch) else max(active["end"], st + 0.24)
            rendered = []
            for j, token_obj in enumerate(ch):
                tok = token_obj["word"].replace("{", "").replace("}", "")
                is_num = bool(re.search(r"\d|₽|м²|%|РНС|РнС|РнВ|ГПЗУ|ПЗЗ|СЭЗ", tok))
                if j == idx:
                    col = "&H001F5AFF&" if not is_num else "&H000AD6FF&"  # #FF5A1F (BGR) или #FFD60A
                    rendered.append(r"{\c" + col + r"\fscx106\fscy106}" + tok + r"{\c&H00FFFFFF&\fscx100\fscy100}")
                else:
                    rendered.append(tok)
            line_txt = " ".join(rendered)
            events.append(f"Dialogue: 0,{fmt_ass_time(st)},{fmt_ass_time(en)},SferaSub,,0,0,0,,{line_txt}")

    out_ass.parent.mkdir(parents=True, exist_ok=True)
    out_ass.write_text(header + "\n".join(events) + "\n", encoding="utf-8")
    print(f"ASS captions saved: {out_ass} ({len(events)} cue events)")


def main():
    p = argparse.ArgumentParser()
    sub = p.add_subparsers(dest="cmd", required=True)

    p_sfx = sub.add_parser("sfx")
    p_sfx.add_argument("--out", default=str(ROOT / "build/reels/_assets/sfx"))

    p_tts = sub.add_parser("tts")
    p_tts.add_argument("--text-file", required=True)
    p_tts.add_argument("--out-audio", required=True)
    p_tts.add_argument("--out-words", required=True)
    p_tts.add_argument("--voice", default="ru-RU-DmitryNeural")
    p_tts.add_argument("--rate", default="+6%")

    p_tr = sub.add_parser("transcribe")
    p_tr.add_argument("--audio", required=True)
    p_tr.add_argument("--out-words", required=True)
    p_tr.add_argument("--model", default="base")

    p_ass = sub.add_parser("ass")
    p_ass.add_argument("--words", required=True)
    p_ass.add_argument("--out-ass", required=True)
    p_ass.add_argument("--chunk", type=int, default=4)

    args = p.parse_args()
    if args.cmd == "sfx":
        gen_sfx_pack(Path(args.out))
    elif args.cmd == "tts":
        txt = Path(args.text_file).read_text(encoding="utf-8").strip()
        asyncio.run(run_tts(txt, Path(args.out_audio), Path(args.out_words), args.voice, args.rate))
    elif args.cmd == "transcribe":
        run_transcribe(Path(args.audio), Path(args.out_words), args.model)
    elif args.cmd == "ass":
        build_ass(Path(args.words), Path(args.out_ass), args.chunk)


if __name__ == "__main__":
    main()
