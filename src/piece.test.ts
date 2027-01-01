import { describe, expect, it } from 'vitest'
import { BARS, FRAGMENTS, HANDS, NOTES, PULSES, pulseText, RANGES, stepsOf, windowOf, whitesIn } from './piece'
import { nearest } from './sound'

describe('Clair de Lune, compases 1 a 8', () => {
  it('cada compás empieza y termina donde corresponde', () => {
    for (const h of HANDS) {
      expect(new Set(NOTES[h].map((n) => Math.floor(n.start / PULSES))).size).toBe(BARS)
      for (const n of NOTES[h]) expect(n.start + n.length).toBeLessThanOrEqual(BARS * PULSES + 1)
    }
  })

  it('una tecla nunca se pide mientras está apretada, ni por la misma mano ni por la otra', () => {
    const all = [...NOTES.right, ...NOTES.left]
    for (const a of all)
      for (const b of all) if (a !== b && a.midi === b.midi && b.start >= a.start) expect(b.start).toBeGreaterThanOrEqual(a.start + a.length)
  })

  it('las manos no se cruzan', () => {
    for (const s of stepsOf([1, BARS])) {
      const notes = (h: 'right' | 'left') => [...s[h].struck, ...s[h].held].map((n) => n.midi)
      if (notes('right').length && notes('left').length) expect(Math.max(...notes('left'))).toBeLessThan(Math.min(...notes('right')))
    }
  })

  it('ningún dedo toca dos teclas a la vez ni se cruza', () => {
    for (const h of HANDS)
      for (const s of stepsOf([1, BARS])) {
        const fingers = [...s[h].struck].sort((a, b) => a.midi - b.midi).map((n) => n.finger)
        expect(fingers).toEqual([...fingers].sort((a, b) => (h === 'right' ? a - b : b - a)))
        expect(new Set(fingers).size).toBe(fingers.length)
      }
  })

  it('en la melodía de la derecha, ir hacia abajo nunca pide un dedo más alto, ni al revés', () => {
    const top = [...new Set(NOTES.right.map((n) => n.start))].map((t) => NOTES.right.filter((n) => n.start === t).sort((a, b) => b.midi - a.midi)[0])
    // Donde solo entra la voz grave con la melodía ligada, lo que sigue sonando arriba es la melodía.
    const melody = top.filter((n) => !NOTES.right.some((m) => m.start < n.start && m.start + m.length > n.start && m.midi > n.midi))
    expect(melody.length).toBeGreaterThan(30)
    melody.slice(1).forEach((n, i) => {
      const before = melody[i]
      if (n.midi !== before.midi) expect(Math.sign(n.finger - before.finger)).toBe(Math.sign(n.midi - before.midi))
    })
  })

  it('los pasos cubren cada parte sin huecos y las dos manos entran en el teclado, con el Do central', () => {
    for (const bars of RANGES)
      for (const wide of [false, true]) {
        const steps = stepsOf(bars)
        expect(steps.reduce((s, x) => s + x.length, 0)).toBe((bars[1] - bars[0] + 1) * PULSES)
        const { from, count } = windowOf(bars, wide)
        for (const n of [60, ...steps.flatMap((s) => HANDS.flatMap((h) => [...s[h].struck, ...s[h].held])).map((n) => n.midi)]) {
          expect(n).toBeGreaterThanOrEqual(from)
          expect(n).toBeLessThan(from + count)
        }
      }
    expect(FRAGMENTS.map((f) => whitesIn(windowOf(f, false).from, windowOf(f, false).count))).toEqual([14, 14, 14, 18])
  })

  it('la obra arranca con silencio y lo ligado llega sostenido al fragmento siguiente', () => {
    expect(stepsOf([1, 2])[0]).toMatchObject({ at: 0, length: 1, right: { struck: [], held: [] }, left: { struck: [], held: [] } })
    expect(stepsOf([3, 4])[0].right.held.map((n) => n.name)).toEqual(['C', 'E♭'])
  })

  it('nombra los pulsos intermedios', () => {
    expect(pulseText(18 + 4)).toBe('5')
    expect(pulseText(18 + 4.5)).toBe('entre 5 y 6')
  })

  it('cada nota usa una grabación a un semitono como mucho', () => {
    const recorded = Array.from({ length: 13 }, (_, i) => 45 + i * 3)
    for (const n of [...NOTES.right, ...NOTES.left]) expect(Math.abs(nearest(n.midi, recorded).from - n.midi)).toBeLessThanOrEqual(1)
    expect(nearest(69, recorded)).toEqual({ from: 69, rate: 1 })
  })
})
