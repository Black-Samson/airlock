# Airlock demo video

The demo film, made from one screen recording with [Remotion](https://remotion.dev) and ffmpeg.
The recording, cut clips, music and renders are not in git (see `.gitignore`).

| File | What it does |
| --- | --- |
| `src/edl.ts` | The whole edit: scenes, cuts, speeds, zooms, clicks, highlights and captions |
| `src/script.ts` | The narration. Captions are made from it, so they match the spoken words |
| `src/Film.tsx` | Puts the scenes on a timeline with 0.6 s crossfades, captions and music |
| `src/Clip.tsx` | Footage in a rounded card, eased zooms, click ripples, highlights |
| `src/Cards.tsx` | Title cards: opening, logo, what's built, closing |
| `src/Captions.tsx` | Burned-in captions |
| `scripts/cut.ts` | Cuts the recording into one clip per scene (crop, speed) into `public/seg/` |
| `scripts/srt.ts` | Writes the matching `.srt` |
| `voice/narrate.py` | Speaks the script with `edge-tts`, voice `en-GB-RyanNeural`, rate -3% (no key needed) |
| `music/mix.py` | Places the voice and lowers the music under it, about -16 LUFS |
| `scripts/stills.ts` | Quick small check frames at any film times |
| `music/make_music.py` | Original calm score (pads, slow chords, no drums), about -20 LUFS |

## Make it

```sh
npm install
# put the recording in clips/ (name in src/edl.ts)
FFMPEG=/path/to/ffmpeg node scripts/cut.ts
pip install edge-tts imageio-ffmpeg numpy
node scripts/lines.ts | python voice/narrate.py
python music/make_music.py "$(node scripts/length.ts)" public/music.wav /path/to/ffmpeg
node scripts/cues.ts | python music/mix.py
npx remotion render Preview out/preview.mp4 --props='{"start":26}'   # a 20 s check
npx remotion render Film out/airlock-demo.mp4                         # H.264 CRF 17, slow, AAC 192k
node scripts/srt.ts out/airlock-demo.srt
```

If Chrome headless can't start (missing `libnss3` etc.), unpack those libraries into `build/syslibs` and set
`LD_LIBRARY_PATH=build/syslibs/usr/lib/x86_64-linux-gnu`.
