/**
 * The edit: every scene, cut, zoom, click and caption of the demo film, in one place.
 * Read by the composition (src/Film.tsx), the cutting script (scripts/cut.ts) and the subtitle export (scripts/srt.ts).
 *
 * Times in `pieces` and `clicks` are seconds in the raw recording. Everything else is seconds from the start of the scene.
 * Positions are always pixels in the raw recording (1916x1032), also in the cropped Telegram scene.
 */

import { LINES } from './script.ts'
import { VOICE_SECONDS } from './voiceTimings.ts'

export const FPS = 30
export const WIDTH = 1920
export const HEIGHT = 1080
/** Crossfade between scenes, in seconds. */
export const FADE = 0.6

export const RECORDING = 'clips/Recording 2026-12-20 161652.mp4'
/** Raw recording size. Each clip is cropped to CLIP_W x CLIP_H. */
export const SOURCE_W = 1916
export const CLIP_W = 1916
export const CLIP_H = 992
/** The browser's own bar (address, extensions) is cut off the top of every browser shot. */
export const BROWSER_BAR = 40

/** [start, end, speed] in the raw recording. */
export type Piece = [number, number, number]
/** Where the camera looks at `t`: centre and width of the visible area. It moves there over the `d` seconds before `t`. */
export interface Zoom {
  t: number
  d?: number
  cx: number
  cy: number
  w: number
}
export interface Click {
  src: number
  x: number
  y: number
}
/** A soft outline drawn around part of the screen. */
export interface Highlight {
  from: number
  to: number
  x: number
  y: number
  w: number
  h: number
}
export interface Caption {
  from: number
  to: number
  text: string
}

/** A spoken line (id in src/script.ts), `at` seconds into its scene. Its caption shows for as long as it is spoken, and at least 3 s. */
export interface Cue {
  line: string
  at: number
  /** Extra seconds the caption stays after the words end. */
  hold?: number
  /** The words are already drawn on the title card, so the caption goes only in the .srt. */
  onCard?: boolean
}

interface Base {
  id: string
  cues: Cue[]
}
export interface CardScene extends Base {
  kind: 'card'
  card: 'open' | 'logo' | 'stack' | 'close'
  duration: number
}
export interface ClipScene extends Base {
  kind: 'clip'
  pieces: Piece[]
  /** Part of the raw frame to keep: x, y, width, height. Defaults to everything below the browser bar. */
  crop?: [number, number, number, number]
  zooms?: Zoom[]
  clicks?: Click[]
  highlights?: Highlight[]
}
export type Scene = CardScene | ClipScene

/** The part of the raw frame a clip keeps. */
export const cropOf = (s: ClipScene): [number, number, number, number] => s.crop ?? [0, BROWSER_BAR, CLIP_W, CLIP_H]

const FULL: Omit<Zoom, 't'> = { cx: SOURCE_W / 2, cy: BROWSER_BAR + CLIP_H / 2, w: SOURCE_W }

export const SCENES: Scene[] = [
  {
    id: 'open',
    cues: [
      { line: 'scams', at: 0.9, onCard: true },
      { line: 'gone', at: 6.4, onCard: true },
    ],
    kind: 'card',
    card: 'open',
    duration: 10.5,
  },
  {
    id: 'logo',
    cues: [{ line: 'airlock', at: 0.7, onCard: true }],
    kind: 'card',
    card: 'logo',
    duration: 8.2,
  },
  {
    id: 'tour',
    cues: [{ line: 'real', at: 0.9, hold: 1.2 }],
    kind: 'clip',
    pieces: [[0.0, 5.2, 0.6]],
    zooms: [{ t: 0, ...FULL }],
  },
  {
    id: 'hero',
    cues: [{ line: 'practice', at: 0.9, hold: 1.2 }],
    kind: 'clip',
    pieces: [
      [9.8, 14.45, 1],
      [14.45, 17.9, 2.5],
      [17.9, 22.0, 1],
    ],
    zooms: [
      { t: 0, ...FULL },
      { t: 2.6, d: 1.8, cx: 470, cy: 540, w: 920 },
      { t: 5.0, d: 0, cx: 470, cy: 540, w: 920 },
      { t: 6.6, d: 1.2, cx: 930, cy: 360, w: 1500 },
    ],
    clicks: [{ src: 13.85, x: 522, y: 641 }],
  },
  {
    id: 'send',
    cues: [
      { line: 'why', at: 4.2, hold: 1 },
      { line: 'nobody', at: 14.6 },
    ],
    kind: 'clip',
    pieces: [
      [21.8, 30.4, 3],
      [30.4, 39.7, 1],
      [39.7, 46.3, 3],
      [46.3, 49.6, 1],
    ],
    zooms: [
      { t: 0, cx: 760, cy: 470, w: 1500 },
      { t: 4.4, d: 1.4, cx: 620, cy: 600, w: 1240 },
      { t: 10.4, d: 0, cx: 620, cy: 600, w: 1240 },
      { t: 11.3, d: 0.9, cx: 640, cy: 610, w: 1300 },
      { t: 14.3, d: 0, cx: 900, cy: 520, w: 1700 },
      { t: 15.6, d: 1.2, cx: 1227, cy: 690, w: 940 },
    ],
    clicks: [{ src: 39.0, x: 419, y: 824 }],
  },
  {
    id: 'cancel',
    cues: [{ line: 'cancel', at: 0.9 }],
    kind: 'clip',
    pieces: [[49.6, 55.6, 1]],
    zooms: [
      { t: 0, cx: 1227, cy: 690, w: 940 },
      { t: 1.4, d: 1.3, cx: 1215, cy: 715, w: 860 },
    ],
    highlights: [{ from: 1.2, to: 5.8, x: 940, y: 766, w: 281, h: 55 }],
  },
  {
    id: 'ready',
    cues: [{ line: 'ready', at: 0.9 }],
    kind: 'clip',
    pieces: [[64.2, 70.2, 1]],
    zooms: [
      { t: 0, cx: 1227, cy: 690, w: 880 },
      { t: 4.2, d: 2.2, cx: 1227, cy: 690, w: 1000 },
    ],
  },
  {
    id: 'guardian',
    cues: [{ line: 'guardian', at: 1.2, hold: 1.2 }],
    kind: 'clip',
    pieces: [[94.0, 102.6, 1]],
    zooms: [
      { t: 0, ...FULL },
      { t: 1.8, d: 1.6, cx: 480, cy: 345, w: 900 },
    ],
  },
  {
    id: 'link',
    cues: [{ line: 'link', at: 0.7 }],
    kind: 'clip',
    pieces: [[153.4, 157.2, 1]],
    zooms: [{ t: 0, cx: 1227, cy: 600, w: 1050 }],
    clicks: [{ src: 155.2, x: 1350, y: 700 }],
  },
  {
    id: 'confirm',
    cues: [{ line: 'confirm', at: 5.0, hold: 2 }],
    kind: 'clip',
    pieces: [
      [169.4, 172.6, 1],
      [174.2, 181.9, 1.4],
      [181.9, 189.2, 2],
      [189.2, 193.6, 1],
    ],
    zooms: [
      { t: 0, cx: 900, cy: 430, w: 1500 },
      { t: 3.2, d: 0, cx: 1000, cy: 450, w: 1500 },
      { t: 4.4, d: 1.2, cx: 1250, cy: 480, w: 1000 },
      { t: 10.2, d: 1.5, cx: 1050, cy: 470, w: 1450 },
    ],
    clicks: [
      { src: 172.0, x: 505, y: 432 },
      { src: 181.05, x: 1365, y: 626 },
    ],
  },
  {
    id: 'telegram',
    cues: [{ line: 'telegram', at: 2.6, hold: 1.2 }],
    kind: 'clip',
    pieces: [[214.0, 224.0, 1]],
    crop: [140, 404, 1100, 569],
    zooms: [
      { t: 0, cx: 680, cy: 690, w: 1090 },
      { t: 6.0, d: 1.8, cx: 410, cy: 770, w: 820 },
    ],
  },
  {
    id: 'dark',
    cues: [{ line: 'dark', at: 0.9 }],
    kind: 'clip',
    pieces: [[285.8, 290.6, 1]],
    zooms: [
      { t: 0, cx: 1000, cy: 400, w: 1700 },
      { t: 3.6, d: 2.4, cx: 1000, cy: 420, w: 1550 },
    ],
    clicks: [{ src: 287.3, x: 1542, y: 79 }],
  },
  {
    id: 'stack',
    cues: [{ line: 'stack', at: 0.7 }],
    kind: 'card',
    card: 'stack',
    duration: 7.8,
  },
  {
    id: 'close',
    cues: [{ line: 'close', at: 1.2, onCard: true }],
    kind: 'card',
    card: 'close',
    duration: 11,
  },
]

/** Length of a scene in seconds. */
export function sceneDuration(s: Scene): number {
  if (s.kind === 'card') return s.duration
  return s.pieces.reduce((sum, [a, b, speed]) => sum + (b - a) / speed, 0)
}

/** Seconds into the scene at which raw-recording time `src` is shown. */
export function toSceneTime(s: ClipScene, src: number): number {
  let out = 0
  for (const [a, b, speed] of s.pieces) {
    if (src >= a && src <= b) return out + (src - a) / speed
    out += (b - a) / speed
  }
  throw new Error(`${s.id}: ${src} s is not in the cut`)
}

export interface Placed {
  scene: Scene
  start: number
  duration: number
}

/** Where each scene starts in the film, with a crossfade between scenes. */
export function timeline() {
  let at = 0
  const placed: Placed[] = SCENES.map((scene, i) => {
    const duration = sceneDuration(scene)
    const start = i === 0 ? 0 : at - FADE
    at = start + duration
    return { scene, start, duration }
  })
  const cues = placed.flatMap(({ scene, start }) =>
    scene.cues.map((c) => {
      const line = LINES.find((l) => l.id === c.line)
      const seconds = VOICE_SECONDS[c.line]
      if (!line || !seconds) throw new Error(`No voice for line ${c.line}`)
      const from = start + c.at
      return { id: c.line, text: line.text, from, spokenTo: from + seconds, onCard: c.onCard ?? false, to: from + Math.max(3.1, seconds + (c.hold ?? 0.5)) }
    }),
  )
  // Never two at once: each caption ends a moment before the next begins, and no line is spoken over another.
  cues.forEach((c, i) => {
    const next = cues[i + 1]
    if (!next) return
    if (c.spokenTo > next.from - 0.3) throw new Error(`Line ${c.id} runs into ${next.id}`)
    c.to = Math.min(c.to, next.from - 0.15)
  })
  const captions: Caption[] = cues.filter((c) => !c.onCard)
  const subtitles: Caption[] = [
    ...cues,
    { from: cues[cues.length - 1].to + 0.1, to: at - 0.4, text: 'airlock-wheat.vercel.app · github.com/Black-Samson/airlock' },
  ]
  return { placed, total: at, cues, captions, subtitles }
}
