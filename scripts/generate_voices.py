#!/usr/bin/env python3
"""
Free Neural Voice Generator for SynthCity Courier Dialogues (via edge-tts).
Generates distinct pt-BR voices per character into assets/voices/pt-BR/<id>.mp3.
"""
import asyncio
import os
import re
import edge_tts

LOCALE = "pt-BR"
OUTPUT_DIR = os.path.join(os.path.dirname(__file__), "..", "assets", "voices", LOCALE)
STORY_FILES = [
    os.path.join(os.path.dirname(__file__), "..", "src", "data", "story_ep01.js"),
    os.path.join(os.path.dirname(__file__), "..", "src", "data", "reactive_city.js"),
]

# Distinct free Microsoft Neural pt-BR voices + pitch/rate profiles for each character
# (Combined with real-time Web Audio robot/radio/ethereal filters in DialogueSystem.js)
VOICE_MAP = {
    "control": {"voice": "pt-BR-AntonioNeural",             "rate": "+0%",  "pitch": "-10Hz"},
    "nora":    {"voice": "pt-BR-FranciscaNeural",           "rate": "+6%",  "pitch": "+8Hz"},
    "vex":     {"voice": "pt-BR-AntonioNeural",             "rate": "+14%", "pitch": "+14Hz"},
    "lyra":    {"voice": "pt-BR-ThalitaMultilingualNeural", "rate": "-2%",  "pitch": "+0Hz"},
    "echo":    {"voice": "pt-BR-FranciscaNeural",           "rate": "-8%",  "pitch": "+16Hz"},
    "fm_host": {"voice": "pt-BR-ThalitaMultilingualNeural", "rate": "+5%",  "pitch": "+3Hz"},
}

def extract_lines(js_path):
    with open(js_path, "r", encoding="utf-8") as f:
        content = f.read()

    # Match objects containing id, speaker, text
    pattern = re.compile(
        r"id:\s*'([^']+)'\s*,\s*speaker:\s*'([^']+)'\s*,\s*text:\s*'([^']+)'",
        re.MULTILINE
    )
    return pattern.findall(content)

async def generate_one(line_id, speaker, text):
    cfg = VOICE_MAP.get(speaker, VOICE_MAP["control"])
    out_path = os.path.join(OUTPUT_DIR, f"{line_id}.mp3")
    if os.path.exists(out_path) and os.path.getsize(out_path) > 1000:
        print(f"[SKIP] {line_id}.mp3 (already exists)")
        return
    # Clean visual-only symbols so TTS reads naturally
    clean_text = text.replace("—", ", ").replace("...", ", ").replace("85m", "85 metros").replace("ECHO-0", "Eco Zero")
    communicate = edge_tts.Communicate(
        clean_text,
        voice=cfg["voice"],
        rate=cfg["rate"],
        pitch=cfg["pitch"]
    )
    await communicate.save(out_path)
    print(f"[OK] {line_id}.mp3 ({speaker} -> {cfg['voice']})")

async def main():
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    lines = []
    for path in STORY_FILES:
        if os.path.exists(path):
            lines.extend(extract_lines(path))
    print(f"Found {len(lines)} dialogue lines. Generating into {OUTPUT_DIR}...")
    for line_id, speaker, text in lines:
        await generate_one(line_id, speaker, text)
    print("Done! All voices generated.")

if __name__ == "__main__":
    asyncio.run(main())
