// Cuts the raw recording into one clip per scene, at the speeds in src/edl.ts, into public/seg/.
// Usage: node scripts/cut.ts [scene-id ...]   (needs FFMPEG, or ffmpeg on the PATH)
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CLIP_H, CLIP_W, cropOf, FPS, RECORDING, SCENES, type ClipScene } from '../src/edl.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const ffmpeg = process.env.FFMPEG ?? 'ffmpeg'
const only = process.argv.slice(2)
mkdirSync(join(root, 'public/seg'), { recursive: true })

for (const scene of SCENES) {
  if (scene.kind !== 'clip' || (only.length && !only.includes(scene.id))) continue
  const s = scene as ClipScene
  const [x, y, w, h] = cropOf(s)
  const parts = s.pieces.map(
    ([a, b, speed], i) => `[0:v]trim=start=${a}:end=${b},setpts=(PTS-STARTPTS)/${speed}[p${i}]`,
  )
  const joined = s.pieces.map((_, i) => `[p${i}]`).join('')
  const filter = [
    ...parts,
    `${joined}concat=n=${s.pieces.length}:v=1:a=0[c]`,
    // Sped-up parts keep every frame they can; fps= picks evenly, so motion stays smooth.
    `[c]crop=${w}:${h}:${x}:${y},scale=${CLIP_W}:${CLIP_H}:flags=lanczos,fps=${FPS},format=yuv420p[v]`,
  ].join(';')
  const out = join(root, 'public/seg', `${s.id}.mp4`)
  execFileSync(
    ffmpeg,
    ['-v', 'error', '-y', '-i', join(root, RECORDING), '-filter_complex', filter, '-map', '[v]', '-an',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '10', '-g', '15', '-movflags', '+faststart', out],
    { stdio: 'inherit' },
  )
  console.log('cut', s.id)
}
