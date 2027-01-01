import { useEffect, useMemo, useState } from 'react'
import { Keyboard, useKeyCount, type KeyMark } from './Keyboard'
import { isBlack, KEYS, noteName } from './music'
import { barOf, FRAGMENTS, PULSES, pulseText, stepsOf, windowStart, type Hand } from './piece'
import { useStore } from './store'

// Cuánto dura cada pulso (una corchea).
const SPEEDS = [
  { name: 'Muy lento', ms: 1400 },
  { name: 'Lento', ms: 900 },
  { name: 'Medio', ms: 500 },
]
const FIRST_KEY = 21 // el piano de 88 teclas va de La 0 a Do 8
const LAST_KEY = 108
const MIDDLE_C = 60

/** El piano entero en miniatura: qué parte se está viendo y dónde queda el Do central. */
function Locator({ from, count }: { from: number; count: number }) {
  const whites = Array.from({ length: LAST_KEY - FIRST_KEY + 1 }, (_, i) => FIRST_KEY + i).filter((n) => !isBlack(n))
  return (
    <svg className="locator" viewBox={`0 0 ${whites.length * 10} 24`} preserveAspectRatio="none" role="img" aria-label="Parte del piano que se ve abajo. El punto amarillo es el Do central.">
      {whites.map((n, i) => (
        <rect key={n} x={i * 10 + 0.5} width={9} height={24} className={n === MIDDLE_C ? 'middle' : n >= from && n < from + count ? 'seen' : ''} />
      ))}
    </svg>
  )
}

export function Piece({ onExit }: { onExit: () => void }) {
  const { settings } = useStore()
  const keyCount = useKeyCount()
  const [hand, setHand] = useState<Hand>('right')
  const [fragment, setFragment] = useState(0)
  const [half, setHalf] = useState(0) // medios pulsos desde el comienzo del fragmento
  const [speed, setSpeed] = useState(0)
  const [playing, setPlaying] = useState(false)

  const steps = useMemo(() => stepsOf(hand, fragment), [hand, fragment])
  const start = (FRAGMENTS[fragment][0] - 1) * PULSES
  const now = start + half / 2
  const index = steps.filter((s) => s.at <= now).length - 1
  const step = steps[index]

  useEffect(() => {
    if (!playing) return
    const t = setInterval(() => setHalf((h) => (h + 1) % (4 * PULSES)), SPEEDS[speed].ms / 2)
    return () => clearInterval(t)
  }, [playing, steps, speed])

  // El celular está en el atril: la pantalla no se puede apagar mientras corre el loop.
  useEffect(() => {
    if (!playing) return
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
  }, [playing])

  const pick = (h: Hand, f: number) => {
    setHand(h)
    setFragment(f)
    setHalf(0)
  }
  const move = (by: number) => {
    setPlaying(false)
    setHalf((steps[(index + by + steps.length) % steps.length].at - start) * 2)
  }

  // En pantallas anchas se ven tres octavas: se agrega la de abajo.
  const from = windowStart(hand, fragment) - (keyCount === KEYS ? 12 : 0)
  const marks: Record<number, KeyMark> = {}
  for (const n of step.held) marks[n.midi - from] = { tone: 'held', finger: n.finger }
  for (const n of step.struck) marks[n.midi - from] = { tone: 'mark', finger: n.finger, label: noteName(n.name, settings.naming) }

  const names = step.struck.map((n) => noteName(n.name, settings.naming)).join(' + ')
  const text = names || (step.held.length ? 'Mantené' : 'Silencio')
  // Mientras corre se cuentan pulsos enteros; el "entre 5 y 6" solo aparece cuando ahí entra una nota.
  const counted = now === step.at ? now : Math.floor(now)

  return (
    <main className="practice piece">
      <header>
        <button className="quiet" onClick={onExit}>Salir</button>
        <div className="chips">
          {(['left', 'right'] as Hand[]).map((h) => (
            <button key={h} className="chip" aria-pressed={hand === h} onClick={() => pick(h, fragment)}>
              {h === 'left' ? 'Izquierda' : 'Derecha'}
            </button>
          ))}
        </div>
        <div className="chips">
          {FRAGMENTS.map(([a, b], f) => (
            <button key={f} className="chip" aria-pressed={fragment === f} aria-label={`Compases ${a} y ${b}`} onClick={() => pick(hand, f)}>
              {a}-{b}
            </button>
          ))}
        </div>
      </header>

      <section className="panel">
        <div className="now" aria-live={playing ? 'off' : 'polite'}>
          <strong>{text}</strong>
          <span>Compás {barOf(now)}, pulso {pulseText(counted)}</span>
        </div>
        <div className="chips controls">
          <button className="chip" onClick={() => move(-1)} aria-label="Paso anterior">◀</button>
          <button className="primary" onClick={() => setPlaying(!playing)}>{playing ? 'Pausa' : 'Loop'}</button>
          <button className="chip" onClick={() => move(1)} aria-label="Paso siguiente">▶</button>
          <button className="chip" onClick={() => setSpeed((speed + 1) % SPEEDS.length)} aria-label={`Velocidad: ${SPEEDS[speed].name}. Tocar para cambiar`}>
            {SPEEDS[speed].name}
          </button>
        </div>
        <div className="pulses" aria-hidden="true">
          {steps.map((s, i) => (
            <i key={s.at} className={`${s.struck.length ? '' : 'rest'} ${s.at === start + PULSES ? 'bar' : ''}`} style={{ flexGrow: s.length }}>
              {i === index && <b style={{ width: `${Math.min(1, (now - s.at + 0.5) / s.length) * 100}%` }} />}
            </i>
          ))}
        </div>
        <Locator from={from} count={keyCount} />
      </section>

      <Keyboard count={keyCount} marks={marks} />
    </main>
  )
}
