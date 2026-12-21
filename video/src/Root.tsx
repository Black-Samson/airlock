import { Composition, Sequence } from 'remotion'
import { FPS, HEIGHT, WIDTH } from './edl'
import { Film, FILM_FRAMES } from './Film'

/** A 20-second window of the film, for checking before the full render. Pass { start } in seconds. */
function Preview({ start }: { start: number }) {
  return (
    <Sequence from={-Math.round(start * FPS)}>
      <Film />
    </Sequence>
  )
}

export function Root() {
  return (
    <>
      <Composition id="Film" component={Film} durationInFrames={FILM_FRAMES} fps={FPS} width={WIDTH} height={HEIGHT} defaultProps={{ sound: true }} />
      <Composition id="Preview" component={Preview} durationInFrames={20 * FPS} fps={FPS} width={WIDTH} height={HEIGHT} defaultProps={{ start: 26 }} />
    </>
  )
}
