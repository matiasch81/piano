// Clair de Lune (Debussy), compases 1 a 8. Notas de la transcripción de Mutopia (dominio público, Keith OHara),
// cotejadas a ojo con la primera edición (E. Fromont, 1905).
export type Hand = 'right' | 'left'

export interface PieceNote {
  midi: number
  name: string // en cifrado, para pasarlo por noteName
  start: number // en corcheas desde el comienzo, 9 por compás
  length: number
  finger: number // sugerencia de Claude: la edición de 1905 no trae digitación
}

export const PULSES = 9
export const BARS = 8
export const FRAGMENTS = [
  [1, 2],
  [3, 4],
  [5, 6],
  [7, 8],
] as const

// Por compás: "pulso:nota octava(duración en corcheas)dedo". Lo ligado al compás siguiente ya va sumado.
const SCORE: Record<Hand, string[]> = {
  right: [
    '3:F5(4)3 3:A♭5(4)5 7:D♭5(4)2 7:F5(4)4',
    '2:C5(1)1 2:E♭5(1)3 3:D♭5(1)2 3:F5(1)4 4:C5(7)1 4:E♭5(7)3',
    '2:B♭4(1)1 2:D♭5(1)2 3:C5(1)1 3:E♭5(1)3 4:B♭4(7)1 4:D♭5(1.5)2 5.5:F5(3)5 8.5:D♭5(2.5)3',
    '2:A♭4(1)1 2:C5(1)2 3:B♭4(1)2 3:D♭5(1)4 4:A♭4(6)1 4:C5(7)3',
    '1:G♭4(6)1 2:B♭4(1)2 3:C5(1)3 4:B♭4(1)2 5:E♭5(1)5 6:B♭4(1)3 7:G♭4(3)1 7:A♭4(1)2 8:B♭4(1)4 9:A♭4(2)3',
    '1:E♭4(6)1 2:G♭4(1)2 3:A♭4(1)4 4:G♭4(3)3 7:E♭4(3)1 7:F4(4)2',
    '1:D♭4(9)1 2:F4(1)3 3:G♭4(1)4 4:F4(1)3 5:B♭4(1)5 6:F4(1)3 7:E♭4(1)2 8:F4(1)4 9:E♭4(2)3',
    '1:B♭3(6)1 2:D♭4(1)2 3:E♭4(1)4 4:D♭4(3)3 7:A♭3(3)1 7:C4(3)2',
  ],
  left: [
    '2:F4(8)4 2:A♭4(8)2',
    '1:G♭4(9)3 1:A4(9)1',
    '1:F4(9)4 1:A♭4(9)2',
    '1:E♭4(9)5 1:G♭4(9)3',
    '1:D♭4(6)2 1:E♭4(6)1 7:C4(3)3 7:E♭4(3)1',
    '1:B♭3(6)4 1:D♭4(6)2 7:A3(3)5 7:C4(3)3',
    '1:A♭3(6)2 1:B♭3(9)1 7:G♭3(3)3',
    '1:F3(6)4 1:A♭3(6)2 7:E♭3(1.5)2 7:G♭3(3)1 8.5:A♭2(2.5)5',
  ],
}

const NATURAL: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

function parse(bars: string[]): PieceNote[] {
  return bars.flatMap((bar, b) =>
    bar.split(' ').map((token) => {
      const m = /^([\d.]+):([A-G]♭?)(\d)\(([\d.]+)\)(\d)$/.exec(token)
      if (!m) throw new Error(`Nota mal escrita: ${token}`)
      const midi = (+m[3] + 1) * 12 + NATURAL[m[2][0]] - (m[2].length - 1)
      return { midi, name: m[2], start: b * PULSES + +m[1] - 1, length: +m[4], finger: +m[5] }
    }),
  )
}

export const NOTES: Record<Hand, PieceNote[]> = { right: parse(SCORE.right), left: parse(SCORE.left) }

export const HANDS: Hand[] = ['right', 'left']
export type Bars = readonly [first: number, last: number]
/** Las dos manos de la obra entera, para estudiarla por partes o escucharla de corrido. */
export const RANGES: Bars[] = [...FRAGMENTS, [1, BARS]]

export interface Step {
  at: number // en corcheas desde el comienzo de la obra
  length: number
  right: Touch
  left: Touch
}
export interface Touch {
  struck: PieceNote[]
  held: PieceNote[]
}

/** Cada momento en que cambia lo que hace alguna de las manos pedidas. Al empezar un compás siempre hay uno. */
export function stepsOf([first, last]: Bars, hands: Hand[] = HANDS): Step[] {
  const from = (first - 1) * PULSES
  const to = last * PULSES
  const bars = Array.from({ length: last - first + 1 }, (_, i) => from + i * PULSES)
  const edges = hands.flatMap((h) => NOTES[h].flatMap((n) => [n.start, n.start + n.length]))
  const times = [...new Set([...bars, ...edges])].filter((t) => t >= from && t < to).sort((a, b) => a - b)
  const touch = (h: Hand, at: number): Touch => ({
    struck: NOTES[h].filter((n) => n.start === at),
    held: NOTES[h].filter((n) => n.start < at && n.start + n.length > at),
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
  const all = stepsOf(bars).flatMap((s) => HANDS.flatMap((h) => [...s[h].struck, ...s[h].held])).map((n) => n.midi)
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

export const barOf = (at: number) => Math.floor(at / PULSES) + 1
export const pulseOf = (at: number) => (at % PULSES) + 1
/** "5" o "entre 5 y 6", para las notas que no caen justo en un pulso. */
export function pulseText(at: number): string {
  const p = pulseOf(at)
  return Number.isInteger(p) ? `${p}` : `entre ${Math.floor(p)} y ${Math.ceil(p)}`
}
