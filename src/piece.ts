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

export interface Step {
  at: number // en corcheas desde el comienzo de la obra
  length: number
  struck: PieceNote[]
  held: PieceNote[]
}

/** Cada momento de un fragmento en que cambia lo que hace la mano. Al empezar un compás siempre hay un paso. */
export function stepsOf(hand: Hand, fragment: number): Step[] {
  const [first, last] = FRAGMENTS[fragment]
  const from = (first - 1) * PULSES
  const to = last * PULSES
  const notes = NOTES[hand].filter((n) => n.start < to && n.start + n.length > from)
  const times = [...new Set([from, from + PULSES, ...notes.flatMap((n) => [n.start, n.start + n.length])])]
    .filter((t) => t >= from && t < to)
    .sort((a, b) => a - b)
  return times.map((at, i) => ({
    at,
    length: (times[i + 1] ?? to) - at,
    struck: notes.filter((n) => n.start === at),
    held: notes.filter((n) => n.start < at && n.start + n.length > at),
  }))
}

/** Do más grave de las dos octavas donde entra todo el fragmento. */
export function windowStart(hand: Hand, fragment: number): number {
  const all = stepsOf(hand, fragment).flatMap((s) => [...s.struck, ...s.held]).map((n) => n.midi)
  const low = Math.floor(Math.min(...all) / 12) * 12
  // Si todo entra en la octava aguda, se muestra también la de abajo, que suele tener el Do central.
  return low > 60 ? low - 12 : low
}

export const barOf = (at: number) => Math.floor(at / PULSES) + 1
export const pulseOf = (at: number) => (at % PULSES) + 1
/** "5" o "entre 5 y 6", para las notas que no caen justo en un pulso. */
export function pulseText(at: number): string {
  const p = pulseOf(at)
  return Number.isInteger(p) ? `${p}` : `entre ${Math.floor(p)} y ${Math.ceil(p)}`
}
