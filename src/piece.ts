import { SCORE } from './score'

export type Hand = 'right' | 'left'

export interface PieceNote {
  midi: number
  name: string // en cifrado, para pasarlo por noteName
  start: number // en corcheas desde el comienzo, 9 por compás
  length: number // tecla apretada
  ring: number // sonido: dura más que la tecla cuando la sostiene el pedal
  finger: number // sugerencia: la edición de 1905 no trae digitación
}

export const PULSES = 9
export const BARS = 72
export const BLOCK = 8 // compases que se pueden escuchar juntos

const NATURAL: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

function parse(bars: string[]): PieceNote[] {
  return bars.flatMap((bar, b) =>
    bar.split(' ').map((token) => {
      const m = /^([\d.]+):([A-G]♭?)(\d)\(([\d.]+)(?:~([\d.]+))?\)(\d)$/.exec(token)
      if (!m) throw new Error(`Nota mal escrita: ${token}`)
      const midi = (+m[3] + 1) * 12 + NATURAL[m[2][0]] - (m[2].length - 1)
      return { midi, name: m[2], start: b * PULSES + +m[1] - 1, length: +m[4], ring: +(m[5] ?? m[4]), finger: +m[6] }
    }),
  )
}

export const NOTES: Record<Hand, PieceNote[]> = { right: parse(SCORE.right), left: parse(SCORE.left) }

export const HANDS: Hand[] = ['right', 'left']
export type Bars = readonly [first: number, last: number]
/** La obra de ocho en ocho compases, y cada bloque de dos en dos. */
export const BLOCKS: Bars[] = Array.from({ length: BARS / BLOCK }, (_, i) => [i * BLOCK + 1, (i + 1) * BLOCK])
export const fragmentsOf = ([first, last]: Bars): Bars[] => Array.from({ length: (last - first + 1) / 2 }, (_, i) => [first + i * 2, first + i * 2 + 1])

export interface Step {
  at: number // en corcheas desde el comienzo de la obra
  length: number
  right: Touch
  left: Touch
}
export interface Touch {
  struck: PieceNote[]
  held: PieceNote[]
  pedal: PieceNote[] // ya sin tecla, pero sigue sonando
}

/** Las notas de una mano que se tocan, se sostienen o siguen sonando en esos compases. */
export const notesIn = ([first, last]: Bars, h: Hand) => NOTES[h].filter((n) => n.start < last * PULSES && n.start + n.ring > (first - 1) * PULSES)

/** Cada momento en que cambia lo que hace alguna de las manos pedidas. Al empezar un compás siempre hay uno. */
export function stepsOf(range: Bars, hands: Hand[] = HANDS): Step[] {
  const [first, last] = range
  const notes = { right: notesIn(range, 'right'), left: notesIn(range, 'left') }
  const from = (first - 1) * PULSES
  const to = last * PULSES
  const bars = Array.from({ length: last - first + 1 }, (_, i) => from + i * PULSES)
  const edges = hands.flatMap((h) => notes[h].flatMap((n) => [n.start, n.start + n.length]))
  const times = [...new Set([...bars, ...edges])].filter((t) => t >= from && t < to).sort((a, b) => a - b)
  const touch = (h: Hand, at: number): Touch => ({
    struck: notes[h].filter((n) => n.start === at),
    held: notes[h].filter((n) => n.start < at && n.start + n.length > at),
    pedal: notes[h].filter((n) => n.start + n.length <= at && n.start + n.ring > at),
  })
  return times.map((at, i) => ({ at, length: (times[i + 1] ?? to) - at, right: touch('right', at), left: touch('left', at) }))
}

const isWhite = (n: number) => ![1, 3, 6, 8, 10].includes(n % 12)
export const whitesIn = (from: number, count: number) => Array.from({ length: count }, (_, i) => from + i).filter(isWhite).length

/**
 * Parte del teclado donde entran las dos manos. Empieza en Do o Fa y termina en Mi o Si, para que se
 * reconozcan los grupos de negras. En pantallas anchas son tres octavas desde un Do, si alcanza.
 */
export function windowOf(bars: Bars, wide: boolean): { from: number; count: number } {
  const all = HANDS.flatMap((h) => notesIn(bars, h).filter((n) => n.start + n.length > (bars[0] - 1) * PULSES)).map((n) => n.midi)
  const low = Math.min(...all)
  let high = Math.max(...all)
  if (wide) {
    const from = Math.floor(low / 12) * 12
    if (high < from + 24) return { from: from - 12, count: 36 }
    if (high < from + 36) return { from, count: 36 }
  }
  const down = (n: number) => {
    while (![0, 5].includes(n % 12)) n--
    return n
  }
  while (![4, 11].includes(high % 12)) high++
  let from = down(low)
  while (whitesIn(from, high - from + 1) < 14) from = down(from - 1)
  return { from, count: high - from + 1 }
}

/**
 * Lo que se ve del teclado. Un bloque de ocho compases puede abarcar tanto que en el celular las teclas quedan
 * finitas: ahí el teclado acompaña de a dos compases.
 */
export function viewOf(bars: Bars, bar: number, wide: boolean): { from: number; count: number } {
  const all = windowOf(bars, wide)
  if (wide || bars[1] - bars[0] < 2 || whitesIn(all.from, all.count) <= 25) return all
  return windowOf(fragmentsOf(bars).find(([, last]) => bar <= last)!, wide)
}

export const barOf = (at: number) => Math.floor(at / PULSES) + 1
export const pulseOf = (at: number) => (at % PULSES) + 1
/** "5", o "5½" para las notas que no caen justo en un pulso. */
export function pulseText(at: number): string {
  const p = pulseOf(at)
  return Math.floor(p) + ['', '¼', '½', '¾'][(p % 1) * 4]
}
