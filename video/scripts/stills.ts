// Renders small check frames at the given film times. Usage: node scripts/stills.ts <out-folder> <seconds> [...]
import { mkdirSync } from 'node:fs'
import { bundle } from '@remotion/bundler'
import { openBrowser, renderStill, selectComposition } from '@remotion/renderer'

const [out, ...times] = process.argv.slice(2)
mkdirSync(out, { recursive: true })
const serveUrl = await bundle({ entryPoint: new URL('../src/index.ts', import.meta.url).pathname })
const browser = await openBrowser('chrome')
const composition = await selectComposition({ serveUrl, id: 'Film', puppeteerInstance: browser })
for (const t of times) {
  await renderStill({ serveUrl, composition, puppeteerInstance: browser, frame: Math.round(Number(t) * 30), scale: 1 / 3, imageFormat: 'jpeg', jpegQuality: 92, output: `${out}/${t.padStart(6, '0')}.jpg` })
}
await browser.close({ silent: true })
