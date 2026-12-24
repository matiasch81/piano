export type Quality = 'M' | 'm'
export type Inversion = 0 | 1 | 2
export type Naming = 'latin' | 'cifrado'

export interface Chord {
  root: number // 0 = Do ... 11 = Si
  quality: Quality
  inversion: Inversion
}

const LATIN: Record<string, string> = { C: 'Do', D: 'Re', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' }
const LETTERS = 'CDEFGAB'
const NATURAL: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

// Nombre más habitual de cada tónica, según el modo.
const ROOTS: Record<Quality, string[]> = {
  M: ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'],
  m: ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'],
}

export const KEYS = 36 // tres octavas, de Do a Si
export const KEYS_NARROW = 24 // en el celular, dos: con tres las teclas quedan demasiado finas para el dedo
export const INVERSIONS: Inversion[] = [0, 1, 2]
export const POSITION = ['posición fundamental', 'primera inversión', 'segunda inversión']
export const POSITION_SHORT = ['Fundamental', '1ª inversión', '2ª inversión']
export const ROOT_CLUE = ['La tónica queda abajo', 'La tónica queda arriba', 'La tónica queda en el medio']
export const FINGERS = [
  [1, 3, 5],
  [1, 2, 5],
  [1, 3, 5],
]

export const mod12 = (n: number) => ((n % 12) + 12) % 12
export const isBlack = (n: number) => [1, 3, 6, 8, 10].includes(mod12(n))
export const chordId = (c: Chord) => `${c.root}${c.quality}:${c.inversion}`

export function noteName(letterName: string, naming: Naming): string {
  return naming === 'latin' ? LATIN[letterName[0]] + letterName.slice(1) : letterName
}

export function rootName(root: number, quality: Quality, naming: Naming): string {
  return noteName(ROOTS[quality][root], naming)
}

/** Nombre completo: "Do mayor" o "Cm". */
export function chordName(c: Pick<Chord, 'root' | 'quality'>, naming: Naming): string {
  const n = rootName(c.root, c.quality, naming)
  if (naming === 'latin') return `${n} ${c.quality === 'M' ? 'mayor' : 'menor'}`
  return c.quality === 'M' ? n : `${n}m`
}

/** Notas bien escritas, en posición fundamental: tónica, tercera, quinta. */
export function spell(root: number, quality: Quality): string[] {
  const name = ROOTS[quality][root]
  const start = LETTERS.indexOf(name[0])
  return [0, quality === 'M' ? 4 : 3, 7].map((semitones, i) => {
    const letter = LETTERS[(start + i * 2) % 7]
    const diff = mod12(root + semitones - NATURAL[letter] + 6) - 6
    return letter + (diff > 0 ? '♯'.repeat(diff) : '♭'.repeat(-diff))
  })
}

/** Semitonos desde el Do grave del teclado, con el bajo en la primera octava. */
export function voicing(c: Chord): number[] {
  const third = c.quality === 'M' ? 4 : 3
  const notes = [c.root, c.root + third, c.root + 7]
  for (let i = 0; i < c.inversion; i++) notes.push(notes.shift()! + 12)
  const shift = Math.floor(notes[0] / 12) * 12
  return notes.map((n) => n - shift)
}

/** Nombres de las notas en el orden en que suenan, de grave a aguda. */
export function voicedNames(c: Chord): string[] {
  const s = spell(c.root, c.quality)
  return [...s.slice(c.inversion), ...s.slice(0, c.inversion)]
}

/** Índice (0 abajo, 2 arriba) de la tónica dentro de la figura. */
export const rootIndex = (c: Chord) => (3 - c.inversion) % 3

/** Acepta cualquier octava: importan las tres notas y cuál es la más grave. */
export function isCorrect(c: Chord, played: number[]): boolean {
  if (played.length < 3) return false
  const want = voicing(c).map(mod12)
  const got = new Set(played.map(mod12))
  return got.size === 3 && want.every((n) => got.has(n)) && mod12(Math.min(...played)) === want[0]
}

/** Explica qué falló cuando las notas están bien pero el bajo no. */
export function sameNotes(c: Chord, played: number[]): boolean {
  const got = new Set(played.map(mod12))
  return got.size === 3 && voicing(c).every((n) => got.has(mod12(n)))
}

/** La misma figura en cada octava donde entra completa, de grave a aguda. */
export function placements(c: Chord, keys: number): number[][] {
  const base = voicing(c)
  return Array.from({ length: Math.floor(keys / 12) }, (_, o) => base.map((n) => n + o * 12)).filter((v) => v[2] < keys)
}

/** Trae las notas de cualquier octava al teclado de la pantalla. */
export function fold(played: number[], keys = KEYS): number[] {
  if (!played.length) return []
  const base = Math.floor(Math.min(...played) / 12) * 12
  return played.map((n) => n - base).filter((n) => n < keys)
}

export const ALL_CHORDS: Chord[] = (['M', 'm'] as Quality[]).flatMap((quality) =>
  Array.from({ length: 12 }, (_, root) => INVERSIONS.map((inversion) => ({ root, quality, inversion }))).flat(),
)
