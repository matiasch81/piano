import { describe, expect, it } from 'vitest'
import { BARS, FRAGMENTS, NOTES, PULSES, pulseText, stepsOf, windowStart, type Hand } from './piece'

const HANDS: Hand[] = ['right', 'left']

describe('Clair de Lune, compases 1 a 8', () => {
  it('cada compás empieza y termina donde corresponde', () => {
    for (const h of HANDS) {
      expect(new Set(NOTES[h].map((n) => Math.floor(n.start / PULSES))).size).toBe(BARS)
      for (const n of NOTES[h]) expect(n.start + n.length).toBeLessThanOrEqual(BARS * PULSES + 1)
    }
  })

  it('una tecla nunca se pide mientras todavía está apretada', () => {
    for (const h of HANDS)
      for (const a of NOTES[h])
        for (const b of NOTES[h]) if (a !== b && a.midi === b.midi && b.start >= a.start) expect(b.start).toBeGreaterThanOrEqual(a.start + a.length)
  })

  it('ningún dedo toca dos teclas a la vez ni se cruza', () => {
    for (const h of HANDS)
      FRAGMENTS.forEach((_, f) => {
        for (const { struck } of stepsOf(h, f)) {
          const fingers = [...struck].sort((a, b) => a.midi - b.midi).map((n) => n.finger)
          const order = [...fingers].sort((a, b) => (h === 'right' ? a - b : b - a))
          expect(fingers).toEqual(order)
          expect(new Set(fingers).size).toBe(fingers.length)
        }
      })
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

  it('los pasos cubren el fragmento sin huecos y entran en dos octavas', () => {
    for (const h of HANDS)
      FRAGMENTS.forEach((_, f) => {
        const steps = stepsOf(h, f)
        expect(steps.reduce((s, x) => s + x.length, 0)).toBe(2 * PULSES)
        const from = windowStart(h, f)
        for (const n of steps.flatMap((s) => [...s.struck, ...s.held])) {
          expect(n.midi).toBeGreaterThanOrEqual(from)
          expect(n.midi).toBeLessThan(from + 24)
        }
      })
  })

  it('la obra arranca con silencio y lo ligado llega sostenido al fragmento siguiente', () => {
    expect(stepsOf('right', 0)[0]).toMatchObject({ at: 0, length: 2, struck: [], held: [] })
    expect(stepsOf('right', 1)[0].held.map((n) => n.name)).toEqual(['C', 'E♭'])
  })

  it('nombra los pulsos intermedios', () => {
    expect(pulseText(18 + 4)).toBe('5')
    expect(pulseText(18 + 4.5)).toBe('entre 5 y 6')
  })
})
