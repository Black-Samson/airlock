"""Original calm score for the Airlock demo, synthesised here (no samples):
warm detuned pads on slow chords, a soft low root, sparse glassy notes, a long stereo room. No drums.

Usage: python make_music.py <seconds> <out.wav> [ffmpeg]
Writes 48 kHz stereo, loudness-normalised to about -20 LUFS so it sits quietly under the film.
"""
import json, subprocess, sys
import numpy as np

DUR = float(sys.argv[1])
OUT = sys.argv[2]
FF = sys.argv[3] if len(sys.argv) > 3 else "ffmpeg"
SR = 48000
N = int(DUR * SR)
rng = np.random.default_rng(20261220)

m2f = lambda m: 440 * 2 ** ((m - 69) / 12)
tt = lambda d: np.arange(int(d * SR)) / SR


def lowpass(x, fc):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    return np.fft.irfft(X / np.sqrt(1 + (f / fc) ** 4), len(x))


def add(buf, x, t, pan=0.0, g=1.0):
    a = int(t * SR)
    if a >= len(buf):
        return
    x = x[: len(buf) - a]
    buf[a : a + len(x), 0] += x * g * np.cos((pan + 1) * np.pi / 4) * 1.414
    buf[a : a + len(x), 1] += x * g * np.sin((pan + 1) * np.pi / 4) * 1.414


def pad_voice(m, d, det):
    """One warm pad note: a few soft harmonics, slow swell in and out, slight vibrato."""
    t = tt(d)
    f = m2f(m) * 2 ** (det / 1200)
    vib = 1 + 0.0015 * np.sin(2 * np.pi * (0.17 + 0.05 * rng.random()) * t + rng.random() * 6)
    ph = 2 * np.pi * np.cumsum(f * vib) / SR + rng.random() * 6
    x = np.sin(ph) + 0.32 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph) + 0.05 * np.sin(4 * ph)
    att, rel = 2.6, 3.4
    env = np.minimum(1, t / att) ** 1.6 * np.minimum(1, np.maximum(0, (d - t) / rel)) ** 1.4
    return x * env


def glass(m, d=4.5):
    """A soft, bell-like note with a gentle attack, so nothing ticks or clicks."""
    t = tt(d)
    f = m2f(m)
    x = np.sin(2 * np.pi * f * t) + 0.25 * np.sin(2 * np.pi * 2 * f * t) * np.exp(-t * 1.5) + 0.06 * np.sin(2 * np.pi * 3.01 * f * t) * np.exp(-t * 3)
    env = (1 - np.exp(-t * 28)) * np.exp(-t * 0.85)
    return x * env


# D major, slow and open: Dmaj9, Bm9, Gmaj9 (6/9 feel), A sus. Each chord lasts 8 s.
CHORDS = [
    (38, [50, 54, 57, 61, 64]),
    (35, [50, 54, 57, 59, 61]),
    (31, [50, 54, 57, 59, 62]),
    (33, [49, 52, 57, 59, 62]),
]
CHORD_S = 8.0
OVER = 3.0  # each chord swells in under the last one

pads = np.zeros((N + SR * 12, 2))
low = np.zeros_like(pads)
bells = np.zeros_like(pads)

# Final chord starts so that it rings through the closing card and fades with it.
end_chord_at = DUR - 11.0
k = 0
t0 = 0.0
while t0 < end_chord_at - 1:
    root, notes = CHORDS[k % 4]
    d = min(CHORD_S + OVER, end_chord_at + OVER - t0)
    for i, m in enumerate(notes):
        for det, pan in ((-7, -0.55), (6, 0.55), (0, 0.0)):
            add(pads, pad_voice(m, d, det), t0, pan + 0.1 * (i - 2) / 2, 0.06 if det else 0.04)
    add(low, pad_voice(root, d, 0), t0, 0, 0.16)
    # A few glassy chord tones, sparse and unhurried.
    tones = [n + 12 for n in notes[1:]]
    for j, q in enumerate((1.5, 4.25, 6.5)):
        if rng.random() < 0.78:
            add(bells, glass(tones[(k + j * 2) % len(tones)]), t0 + q + rng.random() * 0.4, (-0.5, 0.45, -0.1)[j], 0.05)
    t0 += CHORD_S
    k += 1

# Closing: a home Dmaj9 that blooms and slowly fades away with the last card.
for i, m in enumerate([50, 54, 57, 61, 64, 69]):
    for det, pan in ((-7, -0.6), (6, 0.6), (0, 0)):
        add(pads, pad_voice(m, 13.0, det), end_chord_at, pan, 0.06 if det else 0.04)
add(low, pad_voice(38, 13.0, 0), end_chord_at, 0, 0.16)
for j, m in enumerate((74, 78, 81, 85)):
    add(bells, glass(m, 6), end_chord_at + 1.2 + j * 0.55, (-0.4, 0.3, -0.15, 0.45)[j], 0.045)

pads = np.stack([lowpass(pads[:, c], 2400) for c in (0, 1)], 1)
low = np.stack([lowpass(low[:, c], 300) for c in (0, 1)], 1)
bells = np.stack([lowpass(bells[:, c], 5200) for c in (0, 1)], 1)
dry = pads + low + bells

# A long, soft stereo room: decaying noise, darker as it fades.
L = int(4.5 * SR)
t = tt(4.5)
ir = np.stack([lowpass(rng.standard_normal(L) * np.exp(-t * 1.6), 3500) for _ in (0, 1)], 1)
ir /= np.sqrt((ir ** 2).sum(0))
n = 2 ** int(np.ceil(np.log2(len(dry) + L)))
wet = np.stack([np.fft.irfft(np.fft.rfft(dry[:, c], n) * np.fft.rfft(ir[:, c], n), n)[: len(dry)] for c in (0, 1)], 1)
mix = (0.62 * dry + 0.55 * wet)[:N]

# Fade in over 4 s and out over the last 6 s.
fade_in = np.minimum(1, np.arange(N) / (4.0 * SR)) ** 2
fade_out = np.clip((N - np.arange(N)) / (6.0 * SR), 0, 1) ** 1.6
mix *= (fade_in * fade_out)[:, None]
mix *= 0.5 / np.max(np.abs(mix))

raw = OUT + ".raw.wav"
subprocess.run([FF, "-v", "error", "-y", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-i", "-", "-c:a", "pcm_s24le", raw],
               input=mix.astype(np.float32).tobytes(), check=True)
# Measure, then set the level to about -20 LUFS: quiet under the pictures.
m = subprocess.run([FF, "-hide_banner", "-i", raw, "-af", "loudnorm=I=-20:TP=-3:LRA=11:print_format=json", "-f", "null", "-"],
                   capture_output=True, text=True).stderr
j = json.JSONDecoder().raw_decode(m[m.rindex("{"):])[0]
gain = -20 - float(j["input_i"])
subprocess.run([FF, "-v", "error", "-y", "-i", raw, "-af", f"volume={gain:.2f}dB,alimiter=limit=0.7:level=false", "-c:a", "pcm_s24le", OUT], check=True)
subprocess.run(["rm", "-f", raw])
print(f"music {DUR:.1f}s, measured {float(j['input_i']):.1f} LUFS, gain {gain:+.1f} dB -> {OUT}")
