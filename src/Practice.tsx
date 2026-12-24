import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, useKeyCount, type KeyMark } from './Keyboard'
import {
  chordName, FINGERS, fold, isCorrect, noteName, placements, POSITION, ROOT_CLUE, rootIndex, rootName, sameNotes, voicedNames,
  type Naming, type Quality,
} from './music'
import { buildPool, cardKey, Dealer, focusReady, record, type Card } from './progress'
import { getState, setProgress, useStore } from './store'
import { getMidi, subscribeMidi, useMidi } from './midi'

interface Turn {
  card: Card
  place: number // de 0 a 1: en cuál de las octavas donde entra aparece la figura
  phase: 'ask' | 'right' | 'wrong'
  root: number | null
  quality: Quality | null
  picked: number[]
  note: string
}
const SETTLE_MS = 90 // los tres dedos nunca bajan exactamente juntos
const cap = (s: string) => s[0].toUpperCase() + s.slice(1)

export function Practice({ onExit }: { onExit: () => void }) {
  const { settings, progress } = useStore()
  const midi = useMidi()
  const keyCount = useKeyCount()
  const pool = useMemo(() => buildPool(settings.modes, settings.filters), [])
  const dealer = useMemo(() => new Dealer(pool), [])
  const deal = useCallback((): Turn => {
    const { progress, settings } = getState()
    const card = dealer.next(progress, settings.focus, settings.limitMs)
    return { card, place: Math.random(), phase: 'ask', root: null, quality: null, picked: [], note: '' }
  }, [])

  const [turn, setTurn] = useState<Turn>(deal)
  const [tally, setTally] = useState({ ok: 0, n: 0, streak: 0 })
  const shownAt = useRef(performance.now())
  const lastTap = useRef(0)
  const waitRelease = useRef(getMidi().held.length > 0)
  const live = useRef(turn)
  live.current = turn

  const { card, phase } = turn
  const { chord, mode } = card
  const naming = settings.naming
  const other: Naming = naming === 'latin' ? 'cifrado' : 'latin'
  const connected = midi.status === 'connected'

  const next = useCallback(() => {
    if (live.current.phase === 'ask') return
    setTurn((live.current = deal()))
    shownAt.current = performance.now()
  }, [])

  const answer = useCallback((ok: boolean, at: number, extra: Partial<Turn>) => {
    const t = live.current
    if (t.phase !== 'ask') return
    setTurn((live.current = { ...t, ...extra, phase: ok ? 'right' : 'wrong' }))
    setTally((s) => ({ ok: s.ok + (ok ? 1 : 0), n: s.n + 1, streak: ok ? s.streak + 1 : 0 }))
    setProgress(record(getState().progress, cardKey(t.card), ok, Math.max(0, at - shownAt.current), Date.now()))
    navigator.vibrate?.(ok ? 20 : [40, 60, 40])
  }, [])

  const judge = useCallback((played: number[], at: number, shown = played) => {
    const c = live.current.card.chord
    const ok = isCorrect(c, played)
    answer(ok, at, {
      picked: shown,
      note: ok ? '' : sameNotes(c, played) ? 'Las notas están bien, pero es otra inversión.' : 'Hay notas que no son de este acorde.',
    })
  }, [])

  useEffect(() => {
    if (phase !== 'right') return
    const t = setTimeout(next, mode === 'id' ? 1900 : 1400)
    return () => clearTimeout(t)
  }, [turn, next])

  // Piano real: evalúa apenas suenan tres notas. Después de un error, tocar bien la figura también avanza.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const listen = () => {
      const { held } = getMidi()
      clearTimeout(timer)
      if (!held.length) waitRelease.current = false
      if (held.length < 3 || waitRelease.current || live.current.card.mode !== 'play') return
      const at = performance.now()
      timer = setTimeout(() => {
        const t = live.current
        if (t.phase === 'ask') {
          waitRelease.current = true
          judge(held, at, fold(held))
        } else if (t.phase === 'wrong' && isCorrect(t.card.chord, held)) {
          waitRelease.current = true
          next()
        }
      }, SETTLE_MS)
    }
    const off = subscribeMidi(listen)
    return () => {
      clearTimeout(timer)
      off()
    }
  }, [])

  // El celular está en el atril: la pantalla no se puede apagar en medio de la práctica.
  useEffect(() => {
    let lock: { release(): Promise<void> } | undefined
    let gone = false
    const ask = async () => {
      try {
        const l = await navigator.wakeLock?.request('screen')
        if (gone) void l?.release()
        else lock = l
      } catch {
        // Con poca batería el sistema lo puede negar.
      }
    }
    const back = () => !document.hidden && void ask()
    void ask()
    document.addEventListener('visibilitychange', back)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', back)
      void lock?.release()
    }
  }, [])

  // Al parar el celular desaparece la octava aguda: lo marcado ahí no puede seguir contando.
  useEffect(() => {
    setTurn((t) => (t.phase === 'ask' ? { ...t, picked: t.picked.filter((n) => n < keyCount) } : t))
  }, [keyCount])

  const chooseId = (part: { root?: number; quality?: Quality }) => {
    const t = { ...turn, ...part }
    if (t.root === null || t.quality === null) return setTurn(t)
    const ok = t.root === chord.root && t.quality === chord.quality
    answer(ok, performance.now(), {
      root: t.root,
      quality: t.quality,
      note: ok ? '' : `Marcaste ${chordName({ root: t.root, quality: t.quality }, naming)}.`,
    })
  }

  const toggle = (n: number) => {
    lastTap.current = performance.now()
    setTurn((t) => {
      if (t.phase !== 'ask') return t
      if (t.picked.includes(n)) return { ...t, picked: t.picked.filter((k) => k !== n) }
      return t.picked.length < 3 ? { ...t, picked: [...t.picked, n] } : t
    })
  }

  // Marcas del teclado
  const marks: Record<number, KeyMark> = {}
  const options = placements(chord, keyCount)
  const shape = options[Math.floor(turn.place * options.length)]
  if (phase === 'ask') {
    const shown = mode === 'id' ? shape : turn.picked.length ? turn.picked : fold(midi.held, keyCount)
    shown.forEach((n) => (marks[n] = { tone: 'mark' }))
  } else {
    // Al corregir, la figura aparece cerca de donde tocó.
    let at = shape
    if (mode === 'play') {
      const low = Math.min(...turn.picked)
      at = options.sort((a, b) => Math.abs(a[0] - low) - Math.abs(b[0] - low))[0]
      if (phase === 'wrong') turn.picked.forEach((n) => (marks[n] = { tone: 'bad' }))
    }
    at.forEach((n, i) => {
      marks[n] = {
        tone: i === rootIndex(chord) ? 'root' : phase === 'right' ? 'good' : 'mark',
        finger: FINGERS[chord.inversion][i],
        label: noteName(voicedNames(chord)[i], naming),
      }
    })
  }

  const focusing = settings.focus && focusReady(pool, progress)

  return (
    <main className={`practice ${mode} ${phase}`} onClick={phase === 'right' ? next : undefined}>
      <header>
        <button className="quiet" onClick={onExit} aria-label="Salir de la práctica">
          Salir
        </button>
        <p>{mode === 'id' ? '¿Qué acorde es?' : connected ? 'Tocá en el piano' : 'Marcá las tres teclas'}</p>
        <p className="tally" aria-label={`${tally.ok} aciertos de ${tally.n}, racha de ${tally.streak}`}>
          {focusing && <span>Foco</span>}
          {tally.ok}/{tally.n} · racha {tally.streak}
        </p>
      </header>

      <section className="panel" aria-live="polite">
        {phase !== 'ask' ? (
          <div className="result">
            <div>
              <h1>
                {chordName(chord, naming)} <small>{chordName(chord, other)}</small>
              </h1>
              <p>
                {cap(POSITION[chord.inversion])}. {ROOT_CLUE[chord.inversion]}.
              </p>
              {turn.note && <p className="why">{turn.note}</p>}
            </div>
            {phase === 'wrong' ? (
              <button className="primary" onClick={next} autoFocus>
                Siguiente
              </button>
            ) : (
              <span className="yes">¡Bien!</span>
            )}
          </div>
        ) : mode === 'id' ? (
          <div className="answers">
            <div className="roots">
              {Array.from({ length: 12 }, (_, r) => {
                const major = rootName(r, 'M', naming)
                const minor = rootName(r, 'm', naming)
                const label = turn.quality ? rootName(r, turn.quality, naming) : major === minor ? major : `${minor} ${major}`
                return (
                  <button key={r} aria-pressed={turn.root === r} onClick={() => chooseId({ root: r })}>
                    {label}
                  </button>
                )
              })}
            </div>
            <div className="qualities">
              {(['M', 'm'] as Quality[]).map((q) => (
                <button key={q} aria-pressed={turn.quality === q} onClick={() => chooseId({ quality: q })}>
                  {q === 'M' ? 'Mayor' : 'Menor'}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="result">
            <div>
              <h1>
                {chordName(chord, naming)} <small>{chordName(chord, other)}</small>
              </h1>
              <p className="which">{POSITION[chord.inversion]}</p>
            </div>
            {(!connected || turn.picked.length > 0) && (
              <button className="primary" disabled={turn.picked.length < 3} onClick={() => judge(turn.picked, lastTap.current)}>
                {turn.picked.length < 3 ? `${turn.picked.length} de 3` : 'Confirmar'}
              </button>
            )}
          </div>
        )}
      </section>

      <Keyboard count={keyCount} marks={marks} onKey={mode === 'play' && phase === 'ask' ? toggle : undefined} />
    </main>
  )
}
