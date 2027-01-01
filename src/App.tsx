import { useEffect, useState, type ReactNode } from 'react'
import { Keyboard } from './Keyboard'
import { Practice } from './Practice'
import { Piece } from './Piece'
import { FINGERS, fold, INVERSIONS, noteName, POSITION_SHORT, rootName, type Inversion, type Quality } from './music'
import { averageMs, buildPool, cardKey, focusReady, isMastered, parseProgress, score, type Mode } from './progress'
import { ALL_ROOTS, importProgress, resetProgress, updateSettings, useStore } from './store'
import { canUseUsb, connectMidi, connectUsb, useMidi } from './midi'

const go = (screen: string) => (location.hash = screen)
const useScreen = () => {
  const read = () => location.hash.slice(1) || 'inicio'
  const [screen, setScreen] = useState(read)
  useEffect(() => {
    const on = () => setScreen(read())
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return screen
}

export function App() {
  const screen = useScreen()
  if (screen === 'practica') return <Practice onExit={() => go('inicio')} />
  if (screen === 'pieza') return <Piece onExit={() => go('inicio')} />
  if (screen === 'progreso') return <ProgressScreen />
  if (screen === 'ajustes') return <SettingsScreen />
  return <Home />
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button className="chip" aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  )
}

/** Agrega o saca un valor, sin dejar nunca el filtro vacío. */
function flip<T>(list: T[], v: T): T[] {
  const out = list.includes(v) ? list.filter((x) => x !== v) : [...list, v]
  return out.length ? out : list
}

async function fullscreen() {
  try {
    if (document.fullscreenElement) return await document.exitFullscreen()
    await document.documentElement.requestFullscreen()
    await (screen.orientation as any).lock?.('landscape')
  } catch {
    // Donde no se puede girar solo, alcanza con girar el celular.
  }
}

const MODES: { modes: Mode[]; name: string; hint: string }[] = [
  { modes: ['id'], name: 'Identificar', hint: 'Ves la figura, decís qué acorde es' },
  { modes: ['play'], name: 'Tocar', hint: 'Te pide una inversión y la tocás' },
  { modes: ['id', 'play'], name: 'Mezclar', hint: 'Un poco de cada uno' },
]

function Home() {
  const { settings, progress } = useStore()
  const midi = useMidi()
  const f = settings.filters
  const patch = (p: Partial<typeof f>) => updateSettings({ filters: { ...f, ...p } })
  const allRoots = f.roots.length === 12
  const count = buildPool(['id'], f).length
  return (
    <main className="page home">
      <header>
        <h1>Inversiones</h1>
        <nav>
          <button className="quiet" onClick={() => go('progreso')}>Progreso</button>
          <button className="quiet" onClick={() => go('ajustes')}>Ajustes</button>
          {document.fullscreenEnabled && <button className="quiet" onClick={fullscreen}>Pantalla completa</button>}
        </nav>
      </header>

      <p className="hint turn">Con el celular acostado las teclas quedan más cómodas.</p>

      <div className="starts">
        {MODES.map((m) => {
          const pool = buildPool(m.modes, f)
          const done = pool.filter((c) => isMastered(progress.cards[cardKey(c)], settings.limitMs)).length
          return (
            <button
              key={m.name}
              className="start"
              onClick={() => {
                updateSettings({ modes: m.modes })
                go('practica')
              }}
            >
              <strong>{m.name}</strong>
              <span>{m.hint}</span>
              <span className="done">
                {done} de {pool.length} dominadas{settings.focus && focusReady(pool, progress) ? ' · Foco activo' : ''}
              </span>
            </button>
          )
        })}
      </div>

      <button className="start song" onClick={() => go('pieza')}>
        <strong>Clair de Lune</strong>
        <span>La obra entera, de a dos compases, con sonido, las dos manos a la vista, lento y en loop</span>
      </button>

      <section className="filters">
        <h2>Qué practicar: {count} {count === 1 ? 'figura' : 'figuras'}</h2>
        <div className="chips">
          {INVERSIONS.map((i) => (
            <Chip key={i} on={f.positions.includes(i)} onClick={() => patch({ positions: flip<Inversion>(f.positions, i) })}>
              {POSITION_SHORT[i]}
            </Chip>
          ))}
          {(['M', 'm'] as Quality[]).map((q) => (
            <Chip key={q} on={f.qualities.includes(q)} onClick={() => patch({ qualities: flip(f.qualities, q) })}>
              {q === 'M' ? 'Mayores' : 'Menores'}
            </Chip>
          ))}
        </div>
        <div className="chips tonics">
          <Chip on={allRoots} onClick={() => patch({ roots: allRoots ? [0] : ALL_ROOTS })}>Todas</Chip>
          {ALL_ROOTS.map((r) => (
            <Chip key={r} on={!allRoots && f.roots.includes(r)} onClick={() => patch({ roots: allRoots ? [r] : flip(f.roots, r) })}>
              {rootName(r, 'M', settings.naming)}
            </Chip>
          ))}
        </div>
      </section>
      {midi.status === 'connected' && <p className="piano on">Piano conectado: {midi.device}</p>}
    </main>
  )
}

function Top({ title }: { title: string }) {
  return (
    <header>
      <button className="quiet" onClick={() => go('inicio')}>Volver</button>
      <h1>{title}</h1>
    </header>
  )
}

const seconds = (ms: number) => (ms / 1000).toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })

function ProgressScreen() {
  const { settings, progress } = useStore()
  const [mode, setMode] = useState<Mode>(settings.modes[0])
  const stats = (q: Quality, r: number, i: Inversion) => progress.cards[`${mode}:${r}${q}:${i}`]
  const all = (['M', 'm'] as Quality[]).flatMap((q) => ALL_ROOTS.flatMap((r) => INVERSIONS.map((i) => stats(q, r, i))))
  const avg = averageMs(all)
  const mastered = all.filter((s) => isMastered(s, settings.limitMs)).length
  return (
    <main className="page">
      <Top title="Progreso" />
      <div className="chips">
        <Chip on={mode === 'id'} onClick={() => setMode('id')}>Identificar</Chip>
        <Chip on={mode === 'play'} onClick={() => setMode('play')}>Tocar</Chip>
      </div>
      <p className="figures">
        <span><b>{mastered}</b> de 72 dominadas</span>
        <span><b>{avg === null ? 'Sin datos' : `${seconds(avg)} s`}</b> {avg !== null && 'de respuesta promedio'}</span>
      </p>
      <div className="grids">
        {(['M', 'm'] as Quality[]).map((q) => (
          <table key={q}>
            <thead>
              <tr>
                <th scope="col">{q === 'M' ? 'Mayor' : 'Menor'}</th>
                <th scope="col">Fund.</th>
                <th scope="col">1ª</th>
                <th scope="col">2ª</th>
              </tr>
            </thead>
            <tbody>
              {ALL_ROOTS.map((r) => (
                <tr key={r}>
                  <th scope="row">{rootName(r, q, settings.naming)}</th>
                  {INVERSIONS.map((i) => {
                    const s = stats(q, r, i)
                    const ms = averageMs([s])
                    const done = isMastered(s, settings.limitMs)
                    return (
                      <td key={i} style={s && { background: `hsl(${Math.round(score(s, settings.limitMs) * 140)} 48% 34%)` }}>
                        {s ? (ms === null ? 'error' : seconds(ms)) : ''}
                        {done && <span aria-label="dominada"> ✓</span>}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        ))}
      </div>
      <p className="hint">
        El número es tu tiempo promedio en segundos. Rojo cuesta, verde sale solo, ✓ es dominada: 3 aciertos seguidos en menos de {seconds(settings.limitMs)} s.
      </p>
    </main>
  )
}

const MIDI_TEXT = {
  unsupported: 'Este navegador no puede escuchar al piano. En Android usá Chrome.',
  idle: 'Conectá el piano con el cable USB, prendelo y tocá el botón.',
  blocked: 'El navegador no dio acceso al piano. Si estás en la versión de prueba dentro de Claude es lo esperado: el piano se conecta desde la versión publicada en su propia página. Si ya estás ahí, permití los dispositivos MIDI en los permisos del sitio.',
  waiting: 'Android no le informa ningún piano a Chrome. Si tu teléfono tiene un interruptor OTG, activalo y volvé a enchufar: en Xiaomi está en Ajustes > Más opciones de conectividad y se apaga solo a los 10 minutos. Si sigue sin aparecer, probá la conexión directa.',
  connected: 'Conectado. Tocá unas teclas para probar.',
}

function SettingsScreen() {
  const { settings, progress } = useStore()
  const midi = useMidi()
  const [confirming, setConfirming] = useState(false)
  const [pasted, setPasted] = useState('')
  const [message, setMessage] = useState('')
  const held = fold(midi.held)
  const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
  return (
    <main className="page settings">
      <Top title="Ajustes" />
      <section>
        <h2>Nombres de los acordes</h2>
        <div className="chips">
          <Chip on={settings.naming === 'latin'} onClick={() => updateSettings({ naming: 'latin' })}>Do, Re, Mi</Chip>
          <Chip on={settings.naming === 'cifrado'} onClick={() => updateSettings({ naming: 'cifrado' })}>C, D, E</Chip>
        </div>
      </section>
      <section>
        <h2>Modo Foco</h2>
        <div className="chips">
          <Chip on={settings.focus} onClick={() => updateSettings({ focus: true })}>Automático</Chip>
          <Chip on={!settings.focus} onClick={() => updateSettings({ focus: false })}>Apagado</Chip>
        </div>
        <p className="hint">Se activa solo cuando viste 3 veces cada figura elegida. Ahí insiste con las que más te cuestan.</p>
      </section>
      <section>
        <h2><label htmlFor="limit">Dominada en menos de {seconds(settings.limitMs)} segundos</label></h2>
        <input id="limit" type="range" min={1000} max={10000} step={500} value={settings.limitMs} onChange={(e) => updateSettings({ limitMs: +e.target.value })} />
      </section>
      <section>
        <h2>Piano por USB</h2>
        <p>{MIDI_TEXT[midi.status]}{midi.device && ` (${midi.device})`}</p>
        {midi.status !== 'unsupported' && midi.status !== 'connected' && (
          <div className="chips">
            {midi.status === 'waiting' && canUseUsb && (
              <button className="primary" onClick={() => void connectUsb()}>Conexión directa</button>
            )}
            <button className={midi.status === 'waiting' && canUseUsb ? 'chip' : 'primary'} onClick={() => void connectMidi()}>
              {midi.status === 'waiting' ? 'Buscar de nuevo' : 'Conectar piano'}
            </button>
          </div>
        )}
        {midi.report.length > 0 && (
          <details open={midi.status === 'waiting'}>
            <summary>Diagnóstico</summary>
            <pre>{midi.report.join('\n')}</pre>
          </details>
        )}
        {midi.status === 'connected' && (
          <>
            <p aria-live="polite">Notas recibidas: {midi.held.length ? midi.held.map((n) => noteName(NAMES[n % 12], settings.naming) + (Math.floor(n / 12) - 1)).join(', ') : 'ninguna'}</p>
            <div className="mini">
              <Keyboard marks={Object.fromEntries(held.map((n) => [n, { tone: 'mark' as const }]))} />
            </div>
          </>
        )}
      </section>
      <section>
        <h2>Digitación, mano derecha</h2>
        <p>{INVERSIONS.map((i) => `${POSITION_SHORT[i]}: ${FINGERS[i].join('-')}`).join('. ')}.</p>
      </section>
      <section>
        <h2>Tu progreso</h2>
        <p className="hint">Copialo para pasarlo a otro celular o a otra versión de la app, y pegalo allá.</p>
        <div className="chips">
          <button
            className="chip"
            onClick={async () => {
              const text = JSON.stringify(progress)
              try {
                await navigator.clipboard.writeText(text)
                setMessage('Copiado.')
              } catch {
                setPasted(text)
                setMessage('No se pudo copiar solo. Seleccioná el texto de abajo y copialo.')
              }
            }}
          >
            Copiar progreso
          </button>
          <button
            className="chip"
            onClick={() => {
              if (!confirming) return setConfirming(true)
              resetProgress()
              setConfirming(false)
              setMessage('Progreso borrado.')
            }}
          >
            {confirming ? 'Sí, borrar todo' : 'Borrar progreso'}
          </button>
          {confirming && <button className="chip" onClick={() => setConfirming(false)}>No, dejarlo</button>}
        </div>
        <label htmlFor="paste">Pegar progreso</label>
        <textarea id="paste" rows={2} value={pasted} onChange={(e) => setPasted(e.target.value)} />
        <button
          className="chip"
          disabled={!pasted.trim()}
          onClick={() => {
            let p = null
            try {
              p = parseProgress(JSON.parse(pasted))
            } catch {
              // Se avisa abajo.
            }
            if (p) {
              importProgress(p)
              setPasted('')
            }
            setMessage(p ? 'Progreso sumado.' : 'Ese texto no es un progreso copiado de esta app.')
          }}
        >
          Sumar
        </button>
        <p role="status">{message}</p>
      </section>
      <section>
        <h2>Créditos</h2>
        <p className="hint">
          Sonido: Salamander Grand Piano, de Alexander Holm, licencia CC BY 3.0, recortado y pasado a mono. Notas de Clair de Lune: transcripción de Keith OHara para Mutopia, dominio público, corregida con la edición de 1905. Dedos y pedal: sugerencia.
        </p>
      </section>
    </main>
  )
}
