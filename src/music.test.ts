import { describe, expect, it } from 'vitest'
import { ALL_CHORDS, chordId, chordName, fold, isCorrect, KEYS, KEYS_NARROW, mod12, placements, rootIndex, spell, voicedNames, voicing } from './music'

describe('tarjetas', () => {
  it('son 72, sin repetidas', () => {
    expect(ALL_CHORDS).toHaveLength(72)
    expect(new Set(ALL_CHORDS.map(chordId)).size).toBe(72)
  })
  it('entran en el teclado, en orden y en posición cerrada', () => {
    for (const c of ALL_CHORDS) {
      const v = voicing(c)
      expect(v[0]).toBeGreaterThanOrEqual(0)
      expect(v[0]).toBeLessThan(12)
      expect(v[2]).toBeLessThan(KEYS_NARROW)
      expect(v[0] < v[1] && v[1] < v[2] && v[2] - v[0] < 12).toBe(true)
      expect(mod12(v[rootIndex(c)])).toBe(c.root)
    }
  })
  it('se ubican en cada octava donde entran completas', () => {
    expect(placements({ root: 0, quality: 'M', inversion: 0 }, KEYS)).toEqual([[0, 4, 7], [12, 16, 19], [24, 28, 31]])
    expect(placements({ root: 0, quality: 'M', inversion: 2 }, KEYS_NARROW)).toEqual([[7, 12, 16]])
    for (const c of ALL_CHORDS)
      for (const keys of [KEYS, KEYS_NARROW]) {
        const all = placements(c, keys)
        expect(all.length).toBeGreaterThan(0)
        for (const v of all) {
          expect(v[2]).toBeLessThan(keys)
          expect(isCorrect(c, v)).toBe(true)
        }
      }
  })
  it('cada nombre escrito coincide con su tecla y no hay dobles alteraciones', () => {
    const pc: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }
    for (const c of ALL_CHORDS) {
      voicedNames(c).forEach((name, i) => {
        expect(name.length).toBeLessThanOrEqual(2)
        const alt = name[1] === '♯' ? 1 : name[1] === '♭' ? -1 : 0
        expect(mod12(pc[name[0]] + alt)).toBe(mod12(voicing(c)[i]))
      })
    }
  })
})

describe('casos conocidos', () => {
  it('Do mayor en sus tres posiciones', () => {
    expect(voicing({ root: 0, quality: 'M', inversion: 0 })).toEqual([0, 4, 7])
    expect(voicing({ root: 0, quality: 'M', inversion: 1 })).toEqual([4, 7, 12])
    expect(voicing({ root: 0, quality: 'M', inversion: 2 })).toEqual([7, 12, 16])
    expect(voicedNames({ root: 0, quality: 'M', inversion: 2 })).toEqual(['G', 'C', 'E'])
  })
  it('escribe bien los acordes con alteraciones', () => {
    expect(spell(10, 'M')).toEqual(['B♭', 'D', 'F'])
    expect(spell(6, 'm')).toEqual(['F♯', 'A', 'C♯'])
    expect(spell(3, 'm')).toEqual(['E♭', 'G♭', 'B♭'])
    expect(chordName({ root: 10, quality: 'M' }, 'latin')).toBe('Si♭ mayor')
    expect(chordName({ root: 6, quality: 'm' }, 'cifrado')).toBe('F♯m')
  })
})

describe('validación', () => {
  const c = { root: 0, quality: 'M', inversion: 2 } as const
  it('acepta cualquier octava', () => {
    expect(isCorrect(c, [7, 12, 16])).toBe(true)
    expect(isCorrect(c, [67, 72, 76])).toBe(true)
  })
  it('rechaza otra inversión, otras notas o notas de más', () => {
    expect(isCorrect(c, [60, 64, 67])).toBe(false)
    expect(isCorrect(c, [67, 72, 75])).toBe(false)
    expect(isCorrect(c, [67, 72])).toBe(false)
    expect(isCorrect(c, [67, 72, 76, 77])).toBe(false)
  })
  it('cada figura vale solo para su propia tarjeta', () => {
    for (const a of ALL_CHORDS)
      for (const b of ALL_CHORDS) expect(isCorrect(a, voicing(b))).toBe(chordId(a) === chordId(b))
  })
  it('trae el piano real a la pantalla', () => expect(fold([67, 72, 76])).toEqual([7, 12, 16]))
})
