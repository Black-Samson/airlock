"""Speaks every line of src/script.ts with edge-tts (Microsoft neural voices, no key needed).
Usage: node scripts/lines.ts | python voice/narrate.py
Writes public/voice/<id>.wav (48 kHz mono, trimmed) and src/voiceTimings.ts (each line's length in seconds)."""
import asyncio, json, pathlib, subprocess, sys
import edge_tts, imageio_ffmpeg, numpy as np

FF = imageio_ffmpeg.get_ffmpeg_exe()
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "voice"
OUT.mkdir(parents=True, exist_ok=True)
SR = 48000
job = json.load(sys.stdin)
# Light clean-up only: rumble filter, gentle compression, a small sibilance dip.
CLEAN = "highpass=f=75,acompressor=threshold=-22dB:ratio=2.2:attack=12:release=160:makeup=2,deesser=i=0.25,equalizer=f=220:t=q:w=1:g=1"


async def speak(line):
    text = (line.get("say") or line["text"]).replace("’", "'")
    for attempt in range(6):
        audio = b""
        try:
            async for m in edge_tts.Communicate(text, job["voice"], rate=job["rate"]).stream():
                if m["type"] == "audio":
                    audio += m["data"]
            if audio:
                break
        except Exception as e:
            print("retry", line["id"], e, file=sys.stderr)
        await asyncio.sleep(1.5)
    if not audio:
        raise SystemExit(f"no audio for {line['id']}")
    raw = subprocess.run([FF, "-v", "error", "-i", "-", "-af", CLEAN, "-f", "f32le", "-ac", "1", "-ar", str(SR), "-"],
                         input=audio, capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype=np.float32)
    loud = np.where(np.abs(x) > 0.008)[0]
    x = x[max(0, loud[0] - int(0.04 * SR)) : loud[-1] + int(0.12 * SR)].copy()
    n = int(0.012 * SR)
    x[:n] *= np.linspace(0, 1, n)
    x[-n:] *= np.linspace(1, 0, n)
    # Same speaking level for every line.
    x *= 0.12 / np.sqrt((x[np.abs(x) > 0.02] ** 2).mean())
    subprocess.run([FF, "-v", "error", "-y", "-f", "f32le", "-ac", "1", "-ar", str(SR), "-i", "-", "-c:a", "pcm_s24le", str(OUT / f"{line['id']}.wav")],
                   input=x.astype(np.float32).tobytes(), check=True)
    return line["id"], round(len(x) / SR, 3)


async def main():
    res = [await speak(l) for l in job["lines"]]
    body = "".join(f"  {k}: {v},\n" for k, v in res)
    (ROOT / "src" / "voiceTimings.ts").write_text(
        "// Made by voice/narrate.py. Length of each spoken line, in seconds.\nexport const VOICE_SECONDS: Record<string, number> = {\n" + body + "}\n")
    print(body)


asyncio.run(main())
