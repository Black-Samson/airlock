import type { CSSProperties, ReactNode } from 'react'
import { AbsoluteFill, Img, interpolate, staticFile, useCurrentFrame } from 'remotion'
import { FPS, type CardScene } from './edl'
import { C, easeOut, FONT } from './theme'

/** Fades and lifts text in at `from` (s) and, if `to` is given, out again. */
function useRise(from: number, to?: number, lift = 26) {
  const t = useCurrentFrame() / FPS
  const p = easeOut(Math.min(1, Math.max(0, (t - from) / 1.1)))
  const out = to === undefined ? 1 : 1 - Math.min(1, Math.max(0, (t - to) / 0.7))
  return { opacity: p * out, transform: `translateY(${(1 - p) * lift - (1 - out) * 10}px)` } as CSSProperties
}

/** Navy room with a slow, soft glow drifting across it. */
function Room({ children }: { children: ReactNode }) {
  const t = useCurrentFrame() / FPS
  const gx = 50 + 14 * Math.sin(t / 5)
  const gy = 42 + 8 * Math.cos(t / 6.5)
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(1100px 760px at ${gx}% ${gy}%, rgba(61,187,170,0.16), rgba(61,187,170,0) 70%), linear-gradient(180deg, ${C.ink}, ${C.inkDeep})`,
        fontFamily: FONT, color: '#fff', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
      }}
    >
      {children}
    </AbsoluteFill>
  )
}

/** The Airlock doorway, drawn large: two bars slide apart, a gentle sign of the chamber opening. */
function Doorway({ size, open }: { size: number; open: number }) {
  const gap = 18 * open
  return (
    <svg width={size} height={size} viewBox="0 0 96 96" aria-hidden>
      <path d="M14 88V44a34 34 0 0 1 68 0v44z" fill={C.teal} stroke="#fff" strokeWidth={6} strokeLinejoin="round" />
      <path d={`M${39 - gap / 2} 38V70M${57 + gap / 2} 38V70`} stroke={C.ink} strokeWidth={10} strokeLinecap="round" />
    </svg>
  )
}

function Open() {
  const t = useCurrentFrame() / FPS
  const big: CSSProperties = { fontSize: 84, fontWeight: 700, lineHeight: 1.12, letterSpacing: -0.5, maxWidth: 1400 }
  const drift = interpolate(t, [0, 11], [1, 1.035])
  return (
    <Room>
      <div style={{ transform: `scale(${drift})`, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 56 }}>
        <div style={{ ...big, ...useRise(0.5, 5.5) }}>
          Crypto scams took at least <span style={{ color: C.mint }}>$14&nbsp;billion</span> in&nbsp;2025.
        </div>
        <div style={{ ...big, position: 'absolute', top: '50%', marginTop: -50, ...useRise(6.1) }}>
          Once you send, it’s gone.
        </div>
      </div>
      <div style={{ position: 'absolute', bottom: 70, fontSize: 24, color: C.onDark, opacity: 0.85, ...useRise(1.4, 5.5, 10) }}>
        Source: Chainalysis, 2026 Crypto Crime Report
      </div>
    </Room>
  )
}

function Logo() {
  const t = useCurrentFrame() / FPS
  const open = easeOut(Math.min(1, Math.max(0, (t - 0.6) / 1.6)))
  return (
    <Room>
      <div style={{ display: 'flex', alignItems: 'center', gap: 34, ...useRise(0.2) }}>
        <Doorway size={150} open={open * 0.35} />
        <span style={{ fontSize: 132, fontWeight: 800, letterSpacing: -1 }}>Airlock</span>
      </div>
      <div style={{ marginTop: 54, fontSize: 52, fontWeight: 600, lineHeight: 1.3 }}>
        <div style={useRise(1.6)}>Instant for normal payments.</div>
        <div style={{ color: C.mint, ...useRise(3.5) }}>A safety pause only when something looks wrong.</div>
      </div>
    </Room>
  )
}

function Stack() {
  const items = [
    ['Smart contract', 'Soroban, on Stellar'],
    ['Web app', 'No wallet needed to try'],
    ['Telegram bot', 'Alerts for guardians'],
    ['Watcher', 'Releases payments on time'],
  ]
  return (
    <Room>
      <div style={{ fontSize: 60, fontWeight: 700, ...useRise(0.2) }}>What’s built</div>
      <div style={{ display: 'flex', gap: 28, marginTop: 60 }}>
        {items.map(([a, b], i) => (
          <div
            key={a}
            style={{
              width: 330, padding: '34px 26px', borderRadius: 22, background: 'rgba(255,255,255,0.06)',
              border: '1px solid rgba(127,227,212,0.28)', textAlign: 'left', ...useRise(0.8 + i * 0.35),
            }}
          >
            <div style={{ width: 14, height: 14, borderRadius: 7, background: C.teal, marginBottom: 22 }} />
            <div style={{ fontSize: 36, fontWeight: 700 }}>{a}</div>
            <div style={{ fontSize: 26, color: C.onDark, marginTop: 10 }}>{b}</div>
          </div>
        ))}
      </div>
      <div style={{ marginTop: 56, fontSize: 30, color: C.onDark, ...useRise(2.6, undefined, 10) }}>
        Open source · Stellar test network · test money only
      </div>
    </Room>
  )
}

function Close() {
  return (
    <Room>
      <Img src={staticFile('brand/logo-dark.svg')} style={{ height: 96, ...useRise(0.2) }} />
      <div style={{ marginTop: 64, fontSize: 92, fontWeight: 700, letterSpacing: -0.5, ...useRise(0.9) }}>
        Send like you can take it back.
      </div>
      <div style={{ marginTop: 80, display: 'flex', flexDirection: 'column', gap: 18, fontSize: 40, fontWeight: 600, ...useRise(2.4) }}>
        <div style={{ color: C.mint }}>airlock-wheat.vercel.app</div>
        <div style={{ color: C.onDark }}>github.com/Black-Samson/airlock</div>
      </div>
    </Room>
  )
}

export function Card({ scene }: { scene: CardScene }) {
  if (scene.card === 'open') return <Open />
  if (scene.card === 'logo') return <Logo />
  if (scene.card === 'stack') return <Stack />
  return <Close />
}
