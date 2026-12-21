// Prints the narration as JSON, for voice/narrate.py.
import { LINES, RATE, VOICE } from '../src/script.ts'
console.log(JSON.stringify({ voice: VOICE, rate: RATE, lines: LINES }))
