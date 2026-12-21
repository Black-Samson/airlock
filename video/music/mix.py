"""Puts the voice on the timeline and lowers the music under it.
Usage: node scripts/cues.ts | python music/mix.py   ->  public/mix.wav (about -16 LUFS)"""
import json, pathlib, subprocess, sys
import imageio_ffmpeg, numpy as np

FF = imageio_ffmpeg.get_ffmpeg_exe()
PUB = pathlib.Path(__file__).resolve().parent.parent / "public"
SR = 48000
job = json.load(sys.stdin)
N = int(job["total"] * SR)


def load(p, ch):
    raw = subprocess.run([FF, "-v", "error", "-i", str(p), "-f", "f32le", "-ac", str(ch), "-ar", str(SR), "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, ch).astype(float)


voice, talk = np.zeros((N, 1)), np.zeros(N // 480 + 1)
for c in job["cues"]:
    x, a = load(PUB / "voice" / f"{c['id']}.wav", 1), int(c["from"] * SR)
    voice[a : a + len(x)] += x[: N - a]
    talk[int((c["from"] - 0.35) * 100) : int((c["spokenTo"] + 0.25) * 100)] = 1

# Music steps back 10 dB under each line: down in about 0.4 s, back up over about 1.5 s, so it never pumps.
g, cur = np.zeros_like(talk), 0.0
for i, on in enumerate(talk):
    cur += (on - cur) * (0.07 if on > cur else 0.02)
    g[i] = cur
duck = 10 ** (-10 * np.interp(np.arange(N) / 480, np.arange(len(g)), g) / 20)
music = load(PUB / "music.wav", 2)[:N]
music = np.pad(music, ((0, N - len(music)), (0, 0))) * 10 ** (-5 / 20) * duck[:, None]

mix = voice + music
raw = subprocess.run([FF, "-hide_banner", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-i", "-", "-af", "loudnorm=print_format=json", "-f", "null", "-"],
                     input=mix.astype(np.float32).tobytes(), capture_output=True).stderr.decode()
gain = -16 - float(json.JSONDecoder().raw_decode(raw[raw.rindex("{"):])[0]["input_i"])
subprocess.run([FF, "-v", "error", "-y", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-i", "-", "-af",
                f"volume={gain}dB,alimiter=limit=0.8:attack=4:release=60:level=false", "-c:a", "pcm_s24le", str(PUB / "mix.wav")],
               input=mix.astype(np.float32).tobytes(), check=True)
on = np.abs(voice[:, 0]) > 0.02
rms = lambda x: 20 * np.log10(np.sqrt((x ** 2).mean()))
print(f"gain {gain:+.1f} dB, voice is {rms(voice[on]) - rms(music[on]):.1f} dB above the music while speaking")
