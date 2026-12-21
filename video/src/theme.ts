import { continueRender, delayRender, Easing, staticFile } from 'remotion'

/** Brand colours, from web/brand/tokens.css. */
export const C = {
  ink: '#0B2545',
  inkDeep: '#071A33',
  inkSoft: '#3D5369',
  teal: '#3DBBAA',
  mint: '#7FE3D4',
  go: '#0F766E',
  page: '#F2F6F8',
  line: '#CFDAE2',
  onDark: '#D5E2EC',
}

export const FONT = "'Atkinson Hyperlegible Next', Verdana, sans-serif"

/** Calm ease in and out, for zooms and title motion. */
export const ease = Easing.bezier(0.45, 0, 0.2, 1)
export const easeOut = Easing.bezier(0.16, 1, 0.3, 1)

let loaded = false
/** Loads the brand font once, holding the render until it is ready. */
export function loadFont() {
  if (loaded || typeof document === 'undefined') return
  loaded = true
  const handle = delayRender('Atkinson Hyperlegible Next')
  const face = new FontFace('Atkinson Hyperlegible Next', `url(${staticFile('fonts/atkinson.woff2')}) format('woff2')`, {
    weight: '200 800',
  })
  face
    .load()
    .then((f) => {
      ;(document.fonts as unknown as Set<FontFace>).add(f)
      continueRender(handle)
    })
    .catch((e) => {
      console.error(e)
      continueRender(handle)
    })
}
