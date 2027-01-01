import { describe, expect, it } from 'vitest'
import { barOf, BARS, BLOCKS, fragmentsOf, HANDS, NOTES, PULSES, pulseText, stepsOf, viewOf, whitesIn, windowOf } from './piece'
import { nearest } from './sound'

const FRAGMENTS = BLOCKS.flatMap(fragmentsOf)
const name = (b: readonly number[]) => b.join('-')

describe('Clair de Lune', () => {
  it('son 72 compases: 36 fragmentos de dos y 9 bloques de ocho', () => {
    expect(FRAGMENTS.map(name)).toEqual(Array.from({ length: 36 }, (_, i) => `${i * 2 + 1}-${i * 2 + 2}`))
    expect(BLOCKS.map(name)).toEqual(['1-8', '9-16', '17-24', '25-32', '33-40', '41-48', '49-56', '57-64', '65-72'])
  })

  it('cada compás empieza y termina donde corresponde', () => {
    for (const h of HANDS) {
      expect(new Set(NOTES[h].map((n) => Math.floor(n.start / PULSES))).size).toBe(BARS)
      for (const n of NOTES[h]) expect(n.start + n.length).toBeLessThanOrEqual(BARS * PULSES)
    }
  })

  it('una tecla nunca se pide mientras está apretada, ni por la misma mano ni por la otra', () => {
    const all = [...NOTES.right, ...NOTES.left]
    for (const a of all)
      for (const b of all) if (a !== b && a.midi === b.midi && b.start >= a.start) expect(b.start).toBeGreaterThanOrEqual(a.start + a.length)
  })

  it('en los primeros ocho compases las manos no se cruzan', () => {
    for (const s of stepsOf([1, 8])) {
      const notes = (h: 'right' | 'left') => [...s[h].struck, ...s[h].held].map((n) => n.midi)
      if (notes('right').length && notes('left').length) expect(Math.max(...notes('left'))).toBeLessThan(Math.min(...notes('right')))
    }
  })

  it('ningún dedo toca dos teclas a la vez ni se cruza', () => {
    for (const h of HANDS)
      for (const s of stepsOf([1, BARS])) {
        const fingers = [...s[h].struck, ...(s.at >= 8 * PULSES ? s[h].held : [])].sort((a, b) => a.midi - b.midi).map((n) => n.finger)
        expect(fingers).toEqual([...fingers].sort((a, b) => (h === 'right' ? a - b : b - a)))
        expect(new Set(fingers).size).toBe(fingers.length)
      }
  })

  it('lo que una mano mantiene apretado entra en una octava, y el pedal solo alarga', () => {
    for (const h of HANDS) {
      for (const n of NOTES[h]) expect(n.ring).toBeGreaterThanOrEqual(n.length)
      for (const s of stepsOf([1, BARS]).filter((s) => s[h].held.length)) {
        const keys = [...s[h].struck, ...s[h].held].map((n) => n.midi)
        expect(Math.max(...keys) - Math.min(...keys)).toBeLessThanOrEqual(12)
      }
    }
  })

  it('compases 18, 22 y 39: va lo de la edición de 1905, no lo de la transcripción', () => {
    const at = (h: 'right' | 'left', bar: number, pulse: number) => NOTES[h].filter((n) => n.start === (bar - 1) * PULSES + pulse - 1).map((n) => n.midi)
    expect(at('right', 18, 4)).toEqual([72, 82, 84])
    expect(at('left', 22, 1)).toEqual([36, 48])
    expect([...at('right', 39, 9), ...at('left', 39, 9), ...at('left', 39, 9.5)]).toEqual([97, 85])
  })

  it('en la melodía de la derecha de los primeros ocho compases, ir hacia abajo nunca pide un dedo más alto, ni al revés', () => {
    const first = NOTES.right.filter((n) => n.start < 8 * PULSES)
    const top = [...new Set(first.map((n) => n.start))].map((t) => NOTES.right.filter((n) => n.start === t).sort((a, b) => b.midi - a.midi)[0])
    // Donde solo entra la voz grave con la melodía ligada, lo que sigue sonando arriba es la melodía.
    const melody = top.filter((n) => !NOTES.right.some((m) => m.start < n.start && m.start + m.length > n.start && m.midi > n.midi))
    expect(melody.length).toBeGreaterThan(30)
    melody.slice(1).forEach((n, i) => {
      const before = melody[i]
      if (n.midi !== before.midi) expect(Math.sign(n.finger - before.finger)).toBe(Math.sign(n.midi - before.midi))
    })
  })

  it('los pasos cubren cada parte sin huecos y las dos manos entran en el teclado', () => {
    for (const bars of [...FRAGMENTS, ...BLOCKS])
      for (const wide of [false, true]) {
        const steps = stepsOf(bars)
        expect(steps.reduce((s, x) => s + x.length, 0)).toBe((bars[1] - bars[0] + 1) * PULSES)
        for (let bar = bars[0]; bar <= bars[1]; bar++) {
          const { from, count } = viewOf(bars, bar, wide)
          const keys = steps.filter((s) => barOf(s.at) === bar).flatMap((s) => HANDS.flatMap((h) => [...s[h].struck, ...s[h].held])).map((n) => n.midi)
          expect(Math.min(...keys)).toBeGreaterThanOrEqual(from)
          expect(Math.max(...keys)).toBeLessThan(from + count)
        }
      }
    expect(FRAGMENTS.slice(0, 4).map((f) => whitesIn(windowOf(f, false).from, windowOf(f, false).count))).toEqual([14, 14, 14, 18])
  })

  it('la obra arranca con silencio y lo ligado llega sostenido al fragmento siguiente', () => {
    expect(stepsOf([1, 2])[0]).toMatchObject({ at: 0, length: 1, right: { struck: [], held: [] }, left: { struck: [], held: [] } })
    expect(stepsOf([3, 4])[0].right.held.map((n) => n.name)).toEqual(['C', 'E♭'])
  })

  it('nombra los pulsos intermedios', () => {
    expect(pulseText(18 + 4)).toBe('5')
    expect(pulseText(18 + 4.5)).toBe('5½')
  })

  it('cada nota usa una grabación a un semitono como mucho', () => {
    const recorded = Object.keys(import.meta.glob('./piano/*.mp3', { query: '?url' })).map((f) => +/(\d+)\.mp3$/.exec(f)![1])
    for (const n of [...NOTES.right, ...NOTES.left]) expect(Math.abs(nearest(n.midi, recorded).from - n.midi)).toBeLessThanOrEqual(1)
    expect(nearest(69, recorded)).toEqual({ from: 69, rate: 1 })
  })
})
