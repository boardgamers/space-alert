#!/usr/bin/env python3
"""Generate Space Alert ship-computer voice announcements using Kyutai Pocket TTS (alba).

Run with:
  uvx --from pocket-tts --with lameenc python scripts/generate-voices.py
"""
import os
import time
import numpy as np
import lameenc
from pocket_tts import TTSModel

VOICE = "alba"
OUT_DIR = "preview/voices/en"
BITRATE = 48  # kbps mono 24 kHz — crisp speech, ~6-10 KB per clip

CLIPS = {
    # Phases
    "phase-1": "Begin first phase.",
    "phase-2": "First phase ends. Begin second phase.",
    "phase-3": "Second phase ends. Begin third phase.",
    # Phase warnings
    "warn-1-60": "First phase ends in one minute.",
    "warn-1-20": "First phase ends in twenty seconds.",
    "warn-1-5": "First phase ends in five seconds.",
    "warn-2-60": "Second phase ends in one minute.",
    "warn-2-20": "Second phase ends in twenty seconds.",
    "warn-2-5": "Second phase ends in five seconds.",
    "warn-3-60": "Operation ends in one minute.",
    "warn-3-20": "Operation ends in twenty seconds.",
    "warn-3-5": "Operation ends in five seconds.",
    # System / mission events
    "incoming-data": "Incoming data. Draw a card.",
    "data-transfer": "Data transfer opens.",
    "comms-down": "Communications system down.",
    "comms-restored": "Communications system restored.",
    "mission-complete": "Operation ends. Stop programming. Resolving actions.",
    # Composable threat prefixes
    "threat-normal": "Alert. Threat detected.",
    "threat-serious": "Alert. Serious threat detected.",
    "threat-unconfirmed-normal": "Alert. Unconfirmed report. Threat detected.",
    "threat-unconfirmed-serious": "Alert. Unconfirmed report. Serious threat detected.",
    # Composable arrival turns (T+1 .. T+8)
    "time-1": "Time T plus one.",
    "time-2": "Time T plus two.",
    "time-3": "Time T plus three.",
    "time-4": "Time T plus four.",
    "time-5": "Time T plus five.",
    "time-6": "Time T plus six.",
    "time-7": "Time T plus seven.",
    "time-8": "Time T plus eight.",
    # Composable zones
    "zone-red": "Zone Red, Left.",
    "zone-white": "Zone White, Center.",
    "zone-blue": "Zone Blue, Right.",
    "zone-internal": "Internal threat.",
}


def trim_and_normalize(audio: np.ndarray, sr: int) -> np.ndarray:
    """Trim leading/trailing silence tightly and peak-normalize to -1 dBFS."""
    x = np.asarray(audio, dtype=np.float32).flatten()
    peak = float(np.max(np.abs(x))) if x.size else 0.0
    if peak < 1e-6:
        return x
    thresh = peak * 0.015
    above = np.where(np.abs(x) > thresh)[0]
    if above.size:
        pad_pre = int(sr * 0.025)
        pad_post = int(sr * 0.06)
        start = max(0, int(above[0]) - pad_pre)
        end = min(x.size, int(above[-1]) + pad_post)
        x = x[start:end]
    # Short 5ms fade in/out to avoid clicks when chaining
    fade = min(int(sr * 0.005), x.size // 4)
    if fade > 0:
        x = x.copy()
        x[:fade] *= np.linspace(0.0, 1.0, fade, dtype=np.float32)
        x[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)
    peak = float(np.max(np.abs(x)))
    if peak > 0:
        x = x * (0.89 / peak)
    return x


def encode_mp3(audio: np.ndarray, sr: int) -> bytes:
    pcm = np.clip(audio, -1.0, 1.0)
    pcm16 = (pcm * 32767.0).astype(np.int16)
    enc = lameenc.Encoder()
    enc.set_bit_rate(BITRATE)
    enc.set_in_sample_rate(sr)
    enc.set_channels(1)
    enc.set_quality(2)
    return bytes(enc.encode(pcm16.tobytes()) + enc.flush())


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    t0 = time.time()
    print(f"Loading Pocket TTS model (voice={VOICE})...", flush=True)
    model = TTSModel.load_model()
    sr = model.sample_rate
    state = model.get_state_for_audio_prompt(VOICE)
    total_bytes = 0
    for clip_id, text in CLIPS.items():
        # Retry once if a clip ever hits runaway length (> 6.5s)
        best = None
        for attempt in range(2):
            raw = model.generate_audio(state, text).numpy()
            trimmed = trim_and_normalize(raw, sr)
            dur = len(trimmed) / sr
            best = (trimmed, dur)
            if dur <= 6.5:
                break
            print(f"  retrying {clip_id} (attempt {attempt + 1} was {dur:.2f}s)", flush=True)
        trimmed, dur = best
        mp3 = encode_mp3(trimmed, sr)
        out_path = os.path.join(OUT_DIR, f"{clip_id}.mp3")
        with open(out_path, "wb") as f:
            f.write(mp3)
        total_bytes += len(mp3)
        print(f"  {clip_id:28s} {dur:4.2f}s  {len(mp3):6d} B  {text}", flush=True)
    print(
        f"Generated {len(CLIPS)} clips in {time.time() - t0:.1f}s "
        f"(total {total_bytes / 1024:.1f} KB)",
        flush=True,
    )


if __name__ == "__main__":
    main()
