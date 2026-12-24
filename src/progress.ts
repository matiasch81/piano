import { ALL_CHORDS, chordId, type Chord, type Inversion, type Quality } from './music'

export type Mode = 'id' | 'play'
export interface Card {
  mode: Mode
  chord: Chord
}
/** last: últimas respuestas, en milisegundos, o -1 si fue error. */
export interface Stat {
  n: number
  ok: number
  last: number[]
  t: number
}
export interface Progress {
  resetAt: number
  cards: Record<string, Stat>
}
export interface Filters {
  positions: Inversion[]
  qualities: Quality[]
  roots: number[]
}

const KEEP = 5
const MIN_SEEN = 3
const MASTER_STREAK = 3

export const emptyProgress = (): Progress => ({ resetAt: 0, cards: {} })
export const cardKey = (c: Card) => `${c.mode}:${chordId(c.chord)}`

export function buildPool(modes: Mode[], f: Filters): Card[] {
  return modes.flatMap((mode) =>
    ALL_CHORDS.filter(
      (c) => f.positions.includes(c.inversion) && f.qualities.includes(c.quality) && f.roots.includes(c.root),
    ).map((chord) => ({ mode, chord })),
  )
}

export function record(p: Progress, key: string, ok: boolean, ms: number, now: number): Progress {
  const s = p.cards[key] ?? { n: 0, ok: 0, last: [], t: 0 }
  const next = { n: s.n + 1, ok: s.ok + (ok ? 1 : 0), last: [...s.last, ok ? Math.round(ms) : -1].slice(-KEEP), t: now }
  return { ...p, cards: { ...p.cards, [key]: next } }
}

export function isMastered(s: Stat | undefined, limitMs: number): boolean {
  const l = s?.last.slice(-MASTER_STREAK) ?? []
  return l.length === MASTER_STREAK && l.every((ms) => ms >= 0 && ms < limitMs)
}

/** De 0 (cuesta mucho) a 1 (sale solo). */
export function score(s: Stat, limitMs: number): number {
  const points = s.last.map((ms) => (ms < 0 ? 0 : ms < limitMs ? 1 : Math.max(0.35, 0.8 * (limitMs / ms))))
  return points.reduce((a, b) => a + b, 0) / Math.max(1, points.length)
}

export function averageMs(stats: (Stat | undefined)[]): number | null {
  const all = stats.flatMap((s) => s?.last.filter((ms) => ms >= 0) ?? [])
  return all.length ? all.reduce((a, b) => a + b, 0) / all.length : null
}

export const focusReady = (pool: Card[], p: Progress) =>
  pool.length > 0 && pool.every((c) => (p.cards[cardKey(c)]?.n ?? 0) >= MIN_SEEN)

export function weight(s: Stat, limitMs: number): number {
  return isMastered(s, limitMs) ? 0.3 : 1 + 3 * (1 - score(s, limitMs))
}

/**
 * Elige tarjetas. Sin foco reparte por mazos mezclados, así todas salen la misma cantidad de veces.
 * Con foco sortea con más peso para las que cuestan. Nunca repite la anterior si hay otra.
 */
export class Dealer {
  private deck: Card[] = []
  private prev = ''
  constructor(
    private pool: Card[],
    private rnd: () => number = Math.random,
  ) {}

  next(p: Progress, focus: boolean, limitMs: number): Card {
    const card = focus && focusReady(this.pool, p) ? this.weighted(p, limitMs) : this.fromDeck()
    this.prev = cardKey(card)
    return card
  }

  private weighted(p: Progress, limitMs: number): Card {
    const options = this.pool.length > 1 ? this.pool.filter((c) => cardKey(c) !== this.prev) : this.pool
    const w = options.map((c) => weight(p.cards[cardKey(c)], limitMs))
    let r = this.rnd() * w.reduce((a, b) => a + b, 0)
    return options.find((_, i) => (r -= w[i]) < 0) ?? options[options.length - 1]
  }

  private fromDeck(): Card {
    if (!this.deck.length) {
      this.deck = [...this.pool]
      for (let i = this.deck.length - 1; i > 0; i--) {
        const j = Math.floor(this.rnd() * (i + 1))
        ;[this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]]
      }
      const top = this.deck.length - 1
      if (top > 0 && cardKey(this.deck[top]) === this.prev) this.deck.unshift(this.deck.pop()!)
    }
    return this.deck.pop()!
  }
}

/** Une dos copias del progreso: gana el registro más nuevo de cada tarjeta. */
export function merge(a: Progress, b: Progress): Progress {
  const resetAt = Math.max(a.resetAt, b.resetAt)
  const cards: Record<string, Stat> = {}
  for (const src of [a, b])
    for (const [k, s] of Object.entries(src.cards))
      if (s.t > resetAt && (!cards[k] || s.t > cards[k].t)) cards[k] = s
  return { resetAt, cards }
}

/** Lee progreso guardado o pegado, descartando lo que no tenga la forma esperada. */
export function parseProgress(raw: unknown): Progress | null {
  const o = raw as Partial<Progress> | null
  if (!o || typeof o !== 'object' || !o.cards || typeof o.cards !== 'object') return null
  const cards: Record<string, Stat> = {}
  for (const [k, s] of Object.entries(o.cards)) {
    const valid =
      /^(id|play):\d{1,2}[Mm]:[012]$/.test(k) &&
      s &&
      [s.n, s.ok, s.t].every(Number.isFinite) &&
      Array.isArray(s.last) &&
      s.last.every(Number.isFinite)
    if (valid) cards[k] = { n: s.n, ok: s.ok, last: s.last.slice(-KEEP), t: s.t }
  }
  return { resetAt: Number.isFinite(o.resetAt) ? o.resetAt! : 0, cards }
}
