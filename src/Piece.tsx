import { useEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, useKeyCount, type KeyMark } from './Keyboard'
import { isBlack, KEYS, noteName } from './music'
import { barOf, HANDS, NOTES, PULSES, pulseText, RANGES, stepsOf, windowOf, type Hand } from './piece'
import { loadPiano, playNote, release, wakeAudio } from './sound'
import { useStore } from './store'

type Focus = Hand | 'both'

// Cuánto dura cada pulso (una corchea), en segundos.
const SPEEDS = [
  { name: 'Muy lento', s: 1.4 },
  { name: 'Lento', s: 0.9 },
  { name: 'Medio', s: 0.5 },
]
const HAND_NAME: Record<Hand, string> = { right: 'Derecha', left: 'Izquierda' }
const FIRST_KEY = 21 // el piano de 88 teclas va de La 0 a Do 8
const LAST_KEY = 108
const MIDDLE_C = 60
const LOUD = 0.8
const SOFT = 0.3 // la mano que no se practica acompaña más bajo
const AHEAD = 0.2 // segundos de sonido que se programan por adelantado

/** El piano entero en miniatura: qué parte se está viendo y dónde queda el Do central. */
function Locator({ from, count }: { from: number; count: number }) {
  const whites = Array.from({ length: LAST_KEY - FIRST_KEY + 1 }, (_, i) => FIRST_KEY + i).filter((n) => !isBlack(n))
  return (
    <svg className="locator" viewBox={`0 0 ${whites.length * 10} 24`} preserveAspectRatio="none" role="img" aria-label="Parte del piano que se ve abajo, con el Do central marcado">
      {whites.map((n, i) => (
        <rect key={n} x={i * 10 + 0.5} width={9} height={24} className={n === MIDDLE_C ? 'middle' : n >= from && n < from + count ? 'seen' : ''} />
      ))}
    </svg>
  )
}

export function Piece({ onExit }: { onExit: () => void }) {
  const { settings } = useStore()
  const wide = useKeyCount() === KEYS
  const [focus, setFocus] = useState<Focus>('both')
  const [range, setRange] = useState(0)
  const [half, setHalf] = useState(0) // medios pulsos desde el comienzo del fragmento
  const [speed, setSpeed] = useState(1)
  const [playing, setPlaying] = useState(false)
  const [sound, setSound] = useState(true)
  const [audio, setAudio] = useState<'loading' | 'ready' | 'none'>('loading')

  const bars = RANGES[range]
  const start = (bars[0] - 1) * PULSES
  const pulses = (bars[1] - bars[0] + 1) * PULSES
  const steps = useMemo(() => stepsOf(bars), [bars])
  const now = start + half / 2
  const index = steps.filter((s) => s.at <= now).length - 1
  const step = steps[index]

  const volume = (h: Hand) => (!sound ? 0 : focus === 'both' || focus === h ? LOUD : SOFT)
  // El loop lee siempre lo último: cambiar de mano o apagar el sonido no lo corta.
  const live = useRef({ half, volume })
  live.current = { half, volume }

  useEffect(() => {
    let gone = false
    void loadPiano().then((ok) => !gone && setAudio(ok ? 'ready' : 'none'))
    return () => {
      gone = true
      release()
    }
  }, [])

  // El reloj del audio manda también sobre lo que se ve, para que tecla y sonido vayan juntos.
  useEffect(() => {
    if (!playing) return
    const size = pulses * 2
    const tick = SPEEDS[speed].s / 2
    const first = live.current.half
    let gone = false
    let timer: ReturnType<typeof setInterval> | undefined
    void wakeAudio().then((ctx) => {
      if (gone) return
      const clock = () => (ctx ? ctx.currentTime : performance.now() / 1000)
      const t0 = clock() + 0.1
      let next = 0
      const run = () => {
        for (; t0 + next * tick < clock() + AHEAD; next++) {
          const h = (first + next) % size
          const at = start + h / 2
          for (const hand of HANDS)
            for (const n of NOTES[hand]) {
              const end = Math.min(n.start + n.length, start + pulses)
              // Al arrancar y en cada vuelta también suena lo que viene ligado de antes.
              const begins = n.start === at || ((next === 0 || h === 0) && n.start < at && end > at)
              if (begins) playNote(n.midi, live.current.volume(hand), t0 + next * tick, (end - at) * tick * 2)
            }
        }
        const seen = Math.floor((clock() - (ctx?.outputLatency || 0) - t0) / tick)
        setHalf((first + Math.max(0, seen)) % size)
      }
      run()
      timer = setInterval(run, 25)
    })
    return () => {
      gone = true
      clearInterval(timer)
      release()
    }
  }, [playing, start, pulses, speed])

  // El celular está en el atril: la pantalla no se puede apagar mientras corre el loop.
  useEffect(() => {
    if (!playing) return
    let lock: { release(): Promise<void> } | undefined
    let gone = false
    void (async () => {
      try {
        const l = await navigator.wakeLock?.request('screen')
        if (gone) void l?.release()
        else lock = l
      } catch {
        // Con poca batería el sistema lo puede negar.
      }
    })()
    // Al salir de la app no sigue sonando de fondo.
    const hide = () => document.hidden && setPlaying(false)
    document.addEventListener('visibilitychange', hide)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', hide)
      void lock?.release()
    }
  }, [playing])

  const move = async (by: number) => {
    setPlaying(false)
    const to = steps[(index + by + steps.length) % steps.length]
    setHalf((to.at - start) * 2)
    if (!(await wakeAudio())) return
    release(HANDS.flatMap((h) => to[h].held.map((n) => n.midi)))
    for (const h of HANDS) for (const n of to.at === start ? [...to[h].struck, ...to[h].held] : to[h].struck) playNote(n.midi, volume(h))
  }

  const view = windowOf(bars, wide)
  const marks: Record<number, KeyMark> = {}
  for (const h of HANDS) {
    const dim = focus !== 'both' && focus !== h
    for (const n of step[h].held) marks[n.midi] = { tone: h, held: true, dim, finger: dim ? undefined : n.finger }
    for (const n of step[h].struck)
      marks[n.midi] = { tone: h, dim, finger: dim ? undefined : n.finger, label: dim ? undefined : noteName(n.name, settings.naming) }
  }

  // Mientras corre se cuentan pulsos enteros; el "entre 5 y 6" solo aparece cuando ahí entra una nota.
  const counted = now === step.at ? now : Math.floor(now)
  const names = (h: Hand) => {
    const { struck, held } = step[h]
    const list = (struck.length ? struck : held).map((n) => noteName(n.name, settings.naming)).join(' + ')
    return struck.length ? <b>{list}</b> : list ? <span>sigue {list}</span> : <span>silencio</span>
  }

  return (
    <main className="practice piece">
      <header>
        <button className="quiet" onClick={onExit}>Salir</button>
        <div className="chips" role="group" aria-label="Mano que practicás">
          {(['left', 'both', 'right'] as Focus[]).map((h) => (
            <button key={h} className={`chip ${h}`} aria-pressed={focus === h} onClick={() => setFocus(h)}>
              {h === 'both' ? 'Las dos' : HAND_NAME[h]}
            </button>
          ))}
        </div>
        <div className="chips" role="group" aria-label="Compases">
          {RANGES.map(([a, b], i) => (
            <button
              key={i}
              className="chip"
              aria-pressed={range === i}
              aria-label={`Compases ${a} a ${b}`}
              onClick={() => {
                setRange(i)
                setHalf(0)
                live.current.half = 0
                release()
              }}
            >
              {a}-{b}
            </button>
          ))}
        </div>
      </header>

      <section className="panel">
        <div className="now" aria-live={playing ? 'off' : 'polite'}>
          <p className="left">Izq. {names('left')}</p>
          <p className="right">Der. {names('right')}</p>
          <p className="where">Compás {barOf(now)}, pulso {pulseText(counted)}</p>
        </div>
        <div className="chips controls">
          <button className="chip" onClick={() => void move(-1)} aria-label="Paso anterior">◀</button>
          <button className="primary" disabled={audio === 'loading'} onClick={() => setPlaying(!playing)}>
            {audio === 'loading' ? 'Cargando' : playing ? 'Pausa' : 'Loop'}
          </button>
          <button className="chip" onClick={() => void move(1)} aria-label="Paso siguiente">▶</button>
          <button className="chip" onClick={() => setSpeed((speed + 1) % SPEEDS.length)} aria-label={`Velocidad: ${SPEEDS[speed].name}. Tocar para cambiar`}>
            {SPEEDS[speed].name}
          </button>
          <button
            className="chip"
            aria-pressed={sound && audio !== 'none'}
            disabled={audio === 'none'}
            onClick={() => {
              if (sound) release()
              setSound(!sound)
            }}
          >
            {audio === 'none' ? 'Sin sonido' : 'Sonido'}
          </button>
        </div>
        <div className="timeline" aria-hidden="true">
          {HANDS.map((h) => (
            <div key={h} className={`${h} ${focus !== 'both' && focus !== h ? 'dim' : ''}`}>
              {stepsOf(bars, [h]).map((s) => (
                <i key={s.at} className={s[h].struck.length ? 'note' : s[h].held.length ? 'tied' : ''} style={{ flexGrow: s.length }} />
              ))}
            </div>
          ))}
          <b style={{ left: `${(half / 2 / pulses) * 100}%` }} />
        </div>
        <Locator from={view.from} count={view.count} />
      </section>

      <Keyboard {...view} fill={!wide} middle={MIDDLE_C} marks={marks} title={`Teclado con las dos manos, compás ${barOf(now)}`} />
    </main>
  )
}
