import { AbsoluteFill, Audio, interpolate, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { Captions } from './Captions'
import { Card } from './Cards'
import { Clip } from './Clip'
import { FADE, FPS, timeline } from './edl'
import { C, loadFont } from './theme'

const { placed, captions, total } = timeline()
export const FILM_FRAMES = Math.round(total * FPS)

/** One scene, faded in over the last one and out under the next. */
function Faded({ index, children }: { index: number; children: React.ReactNode }) {
  const f = useCurrentFrame()
  const len = placed[index].duration * FPS
  const fade = FADE * FPS
  const first = index === 0
  const last = index === placed.length - 1
  const o = interpolate(f, [0, fade, len - fade, len], [first ? 1 : 0, 1, 1, last ? 1 : 1], {
    extrapolateLeft: 'clamp', extrapolateRight: 'clamp',
  })
  return <AbsoluteFill style={{ opacity: o }}>{children}</AbsoluteFill>
}

export function Film({ sound = true }: { sound?: boolean }) {
  loadFont()
  const f = useCurrentFrame()
  // Fade the whole film from and to navy at the very ends.
  const edge = interpolate(f, [0, 18, FILM_FRAMES - 24, FILM_FRAMES], [1, 0, 0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })
  return (
    <AbsoluteFill style={{ background: C.page }}>
      {placed.map(({ scene, start, duration }, i) => (
        <Sequence key={scene.id} from={Math.round(start * FPS)} durationInFrames={Math.round(duration * FPS)} name={scene.id}>
          <Faded index={i}>
            <AbsoluteFill style={{ background: C.page }}>
              {scene.kind === 'card' ? <Card scene={scene} /> : <Clip scene={scene} />}
            </AbsoluteFill>
          </Faded>
        </Sequence>
      ))}
      <Captions captions={captions} />
      <AbsoluteFill style={{ background: C.ink, opacity: edge }} />
      {sound && <Audio src={staticFile('mix.wav')} />}
    </AbsoluteFill>
  )
}
