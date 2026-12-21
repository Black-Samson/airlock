import { AbsoluteFill, useCurrentFrame } from 'remotion'
import { FPS, type Caption } from './edl'
import { C, easeOut, FONT } from './theme'

const FADE_IN = 0.45
const FADE_OUT = 0.4

/** Burned-in captions: bottom centre, below the footage, white on a soft navy box. */
export function Captions({ captions }: { captions: Caption[] }) {
  const t = useCurrentFrame() / FPS
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {captions.map((c) => {
        if (t < c.from || t > c.to) return null
        const pin = easeOut(Math.min(1, (t - c.from) / FADE_IN))
        const pout = Math.min(1, (c.to - t) / FADE_OUT)
        const o = Math.min(pin, pout)
        return (
          <div
            key={c.from}
            style={{
              position: 'absolute', left: 0, right: 0, bottom: 34, display: 'flex', justifyContent: 'center',
              opacity: o, transform: `translateY(${(1 - pin) * 12}px)`,
            }}
          >
            <div
              style={{
                maxWidth: 1360, padding: '16px 34px 18px', borderRadius: 20, background: 'rgba(11,37,69,0.88)',
                boxShadow: '0 10px 30px rgba(11,37,69,0.25)', color: '#fff', fontFamily: FONT, fontSize: 42,
                fontWeight: 600, lineHeight: 1.3, textAlign: 'center', textWrap: 'balance',
                border: `1px solid rgba(127,227,212,0.25)`,
              }}
            >
              {c.text}
            </div>
          </div>
        )
      })}
    </AbsoluteFill>
  )
}

