// Prints the film's length and where each line is spoken, as JSON, for music/mix.py.
import { timeline } from '../src/edl.ts'
const { total, cues } = timeline()
console.log(JSON.stringify({ total, cues }))
