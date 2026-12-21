import { AbsoluteFill, interpolate, OffthreadVideo, staticFile, useCurrentFrame } from 'remotion'
import { CLIP_H, CLIP_W, cropOf, FPS, toSceneTime, type ClipScene, type Zoom } from './edl'
import { C, ease, easeOut, FONT } from './theme'

/** The footage sits in a rounded card on the page background, with room above it for a small label. */
export const CARD_W = 1560
export const CARD_H = Math.round((CARD_W * CLIP_H) / CLIP_W)
const CARD_X = (1920 - CARD_W) / 2
const CARD_Y = 70
const S0 = CARD_W / CLIP_W

/** Where the camera is at `t`: every zoom moves there over its `d` seconds, eased; d = 0 is a cut. */
function camera(zooms: Zoom[], t: number) {
  let { cx, cy, w } = zooms[0]
  for (const z of zooms.slice(1)) {
    const d = z.d ?? 1
    const p = d === 0 ? (t >= z.t ? 1 : 0) : ease(Math.min(1, Math.max(0, (t - (z.t - d)) / d)))
    if (p <= 0) break
    // Width moves on a log scale, so zooming in and out feel equally fast.
    w = Math.exp(Math.log(w) + (Math.log(z.w) - Math.log(w)) * p)
    cx += (z.cx - cx) * p
    cy += (z.cy - cy) * p
  }
  return { cx, cy, w }
}

export function Clip({ scene }: { scene: ClipScene }) {
  const frame = useCurrentFrame()
  const t = frame / FPS
  const [x0, y0, cropW, cropH] = cropOf(scene)
  // Raw-recording pixels to pixels of the cut clip.
  const fx = CLIP_W / cropW
  const fy = CLIP_H / cropH
  const toClip = (x: number, y: number) => [(x - x0) * fx, (y - y0) * fy] as const

  const raw = camera(scene.zooms ?? [{ t: 0, cx: x0 + cropW / 2, cy: y0 + cropH / 2, w: cropW }], t)
  const k = Math.max(1, CLIP_W / (raw.w * fx))
  const visW = CLIP_W / k
  const visH = CLIP_H / k
  let [cx, cy] = toClip(raw.cx, raw.cy)
  cx = Math.min(CLIP_W - visW / 2, Math.max(visW / 2, cx))
  cy = Math.min(CLIP_H - visH / 2, Math.max(visH / 2, cy))
  const tx = CARD_W / 2 - cx * S0 * k
  const ty = CARD_H / 2 - cy * S0 * k

  return (
    <AbsoluteFill>
      <div
        style={{
          position: 'absolute', left: CARD_X, top: CARD_Y - 50, display: 'flex', alignItems: 'center', gap: 10,
          fontFamily: FONT, fontSize: 22, fontWeight: 700, color: C.inkSoft, letterSpacing: 0.2,
        }}
      >
        <span style={{ width: 10, height: 10, borderRadius: 5, background: C.teal }} />
        Real app · Stellar test network · free test money
      </div>
      <div
        style={{
          position: 'absolute', left: CARD_X, top: CARD_Y, width: CARD_W, height: CARD_H, overflow: 'hidden', borderRadius: 22,
          background: '#fff', boxShadow: '0 30px 80px rgba(11,37,69,0.18), 0 2px 6px rgba(11,37,69,0.08)',
          outline: `1px solid ${C.line}`,
        }}
      >
        <div
          style={{
            position: 'absolute', width: CARD_W, height: CARD_H, transformOrigin: '0 0',
            transform: `translate(${tx}px, ${ty}px) scale(${k})`,
          }}
        >
          <OffthreadVideo src={staticFile(`seg/${scene.id}.mp4`)} muted style={{ width: CARD_W, height: CARD_H, display: 'block' }} />
          {(scene.highlights ?? []).map((h, i) => {
            const [hx, hy] = toClip(h.x, h.y)
            const o = interpolate(t, [h.from, h.from + 0.5, h.to - 0.4, h.to], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
            const pulse = 1 + 0.04 * Math.sin(((t - h.from) / 1.6) * Math.PI * 2)
            const pad = 10 / k
            return (
              <div
                key={i}
                style={{
                  position: 'absolute', left: hx * S0 - pad, top: hy * S0 - pad, width: h.w * fx * S0 + 2 * pad, height: h.h * fy * S0 + 2 * pad,
                  borderRadius: 14 / k, border: `${4 / k}px solid ${C.teal}`, boxShadow: `0 0 ${24 / k}px rgba(61,187,170,0.55)`,
                  opacity: o, transform: `scale(${pulse})`,
                }}
              />
            )
          })}
          {(scene.clicks ?? []).map((c, i) => {
            const at = toSceneTime(scene, c.src)
            const dt = t - at
            if (dt < -0.2 || dt > 0.6) return null
            const [px, py] = toClip(c.x, c.y)
            const dot = interpolate(dt, [-0.2, 0, 0.3, 0.6], [0, 0.55, 0.45, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
            const grow = easeOut(Math.min(1, Math.max(0, dt / 0.55)))
            const ring = dt < 0 ? 0 : 1 - grow
            const r = (22 + 46 * grow) / k
            return (
              <div key={i}>
                <div
                  style={{
                    position: 'absolute', left: px * S0 - 22 / k, top: py * S0 - 22 / k, width: 44 / k, height: 44 / k, borderRadius: '50%',
                    background: C.teal, opacity: dot,
                  }}
                />
                <div
                  style={{
                    position: 'absolute', left: px * S0 - r, top: py * S0 - r, width: 2 * r, height: 2 * r, borderRadius: '50%',
                    border: `${3 / k}px solid ${C.teal}`, opacity: ring * 0.9,
                  }}
                />
              </div>
            )
          })}
        </div>
      </div>
    </AbsoluteFill>
  )
}
