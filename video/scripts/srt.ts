// Writes the subtitles (burned-in captions plus title-card text) as an .srt, from the same timing as the film.
// Usage: node scripts/srt.ts out/airlock-demo.srt
import { writeFileSync } from 'node:fs'
import { timeline } from '../src/edl.ts'

const stamp = (s: number) => {
  const ms = Math.round(s * 1000)
  const p = (n: number, w = 2) => String(n).padStart(w, '0')
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`
}
const body = timeline()
  .subtitles.map((c, i) => `${i + 1}\n${stamp(c.from)} --> ${stamp(c.to)}\n${c.text}\n`)
  .join('\n')
writeFileSync(process.argv[2] ?? 'out/airlock-demo.srt', body)
console.log(body)
