import { describe, expect, it } from 'vitest'
import { buildPool, cardKey, Dealer, emptyProgress, focusReady, isMastered, merge, parseProgress, record, type Progress } from './progress'

const all = { positions: [0, 1, 2] as (0 | 1 | 2)[], qualities: ['M', 'm'] as ('M' | 'm')[], roots: [...Array(12).keys()] }
const fill = (p: Progress, key: string, results: number[]) =>
  results.reduce((acc, ms, i) => record(acc, key, ms >= 0, ms, i + 1), p)

describe('mazo', () => {
  it('respeta los filtros', () => {
    expect(buildPool(['id', 'play'], all)).toHaveLength(144)
    expect(buildPool(['id'], { ...all, positions: [1, 2], qualities: ['M'], roots: [0, 7] })).toHaveLength(4)
  })
  it('sin foco reparte parejo y no repite seguidas', () => {
    const pool = buildPool(['id'], { ...all, roots: [0] })
    const d = new Dealer(pool)
    const count: Record<string, number> = {}
    let prev = ''
    for (let i = 0; i < pool.length * 50; i++) {
      const k = cardKey(d.next(emptyProgress(), true, 3000))
      expect(k).not.toBe(prev)
      prev = k
      count[k] = (count[k] ?? 0) + 1
    }
    expect(Object.values(count)).toEqual(Array(6).fill(50))
  })
  it('con una sola tarjeta sigue andando', () => {
    const d = new Dealer(buildPool(['id'], { positions: [1], qualities: ['M'], roots: [0] }))
    expect(cardKey(d.next(emptyProgress(), true, 3000))).toBe(cardKey(d.next(emptyProgress(), true, 3000)))
  })
  it('con foco insiste en las que cuestan sin abandonar las dominadas', () => {
    const pool = buildPool(['id'], { ...all, roots: [0] })
    let p = emptyProgress()
    pool.forEach((c, i) => (p = fill(p, cardKey(c), i === 0 ? [-1, -1, -1] : [900, 900, 900])))
    expect(focusReady(pool, p)).toBe(true)
    const d = new Dealer(pool)
    const count: Record<string, number> = {}
    for (let i = 0; i < 3000; i++) {
      const k = cardKey(d.next(p, true, 3000))
      count[k] = (count[k] ?? 0) + 1
    }
    const [hard, ...easy] = pool.map((c) => count[cardKey(c)] ?? 0)
    expect(hard).toBeGreaterThan(Math.max(...easy) * 2)
    expect(Math.min(...easy)).toBeGreaterThan(0)
  })
})

describe('dominio', () => {
  it('pide 3 seguidas por debajo del umbral', () => {
    const s = (r: number[]) => fill(emptyProgress(), 'id:0M:1', r).cards['id:0M:1']
    expect(isMastered(s([1000, 1000]), 3000)).toBe(false)
    expect(isMastered(s([-1, 1000, 1000, 1000]), 3000)).toBe(true)
    expect(isMastered(s([1000, 1000, 1000, -1]), 3000)).toBe(false)
    expect(isMastered(s([1000, 1000, 4000]), 3000)).toBe(false)
    expect(isMastered(s([1000, 1000, 4000]), 5000)).toBe(true)
  })
})

describe('guardado', () => {
  it('al unir gana lo más nuevo y un reinicio no revive lo viejo', () => {
    const a = { resetAt: 0, cards: { 'id:0M:1': { n: 1, ok: 1, last: [900], t: 10 } } }
    const b = { resetAt: 0, cards: { 'id:0M:1': { n: 2, ok: 1, last: [900, -1], t: 20 } } }
    expect(merge(a, b).cards['id:0M:1'].n).toBe(2)
    expect(merge(a, { resetAt: 15, cards: {} }).cards).toEqual({})
  })
  it('descarta datos rotos', () => {
    expect(parseProgress('hola')).toBeNull()
    expect(parseProgress({ cards: { x: 1, 'id:0M:1': { n: 1, ok: 1, last: [5], t: 1 }, 'id:0M:2': null } })?.cards).toEqual({
      'id:0M:1': { n: 1, ok: 1, last: [5], t: 1 },
    })
  })
})
