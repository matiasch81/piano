// Piano de verdad, grabado: Salamander Grand Piano de Alexander Holm (CC BY 3.0), recortado y pasado a mono.
// Los archivos viajan con la app, así que suena sin conexión y sin pedirle nada a otro servidor.
const FILES = import.meta.glob('./piano/*.mp3', { eager: true, query: '?url', import: 'default' }) as Record<string, string>

const buffers = new Map<number, AudioBuffer>()
let loading: Promise<boolean> | null = null

async function bytes(url: string): Promise<ArrayBuffer> {
  // En la versión de un solo archivo el audio viene adentro, como texto.
  if (url.startsWith('data:')) return Uint8Array.from(atob(url.slice(url.indexOf(',') + 1)), (c) => c.charCodeAt(0)).buffer
  const r = await fetch(url)
  if (!r.ok) throw new Error(`No se pudo leer ${url}`)
  return r.arrayBuffer()
}

/** Prepara el sonido. Devuelve false si este navegador no puede. */
export function loadPiano(): Promise<boolean> {
  loading ??= (async () => {
    try {
      const decoder = new OfflineAudioContext(1, 1, 44100)
      await Promise.all(
        Object.entries(FILES).map(async ([path, url]) => {
          buffers.set(Number(/(\d+)\.mp3$/.exec(path)![1]), await decoder.decodeAudioData(await bytes(url)))
        }),
      )
      return buffers.size > 0
    } catch (e) {
      console.warn('Sin sonido', e)
      loading = null // así se puede volver a intentar
      return false
    }
  })()
  return loading
}

/** Grabación más cercana y cuánto hay que acelerarla para llegar a la nota. */
export function nearest(midi: number, recorded: number[]): { from: number; rate: number } {
  const from = recorded.reduce((a, b) => (Math.abs(b - midi) < Math.abs(a - midi) ? b : a))
  return { from, rate: 2 ** ((midi - from) / 12) }
}

interface Voice {
  midi: number
  gain: GainNode
  source: AudioBufferSourceNode
}
const RELEASE = 0.12
const voices = new Set<Voice>()
let ctx: AudioContext | null = null
let out: AudioNode | null = null

/** Hay que llamarla desde un toque: los navegadores no dejan sonar nada antes. */
export async function wakeAudio(): Promise<AudioContext | null> {
  try {
    if (!ctx) {
      ctx = new AudioContext()
      // Evita que varias notas juntas saturen el parlante del celular.
      const limiter = new DynamicsCompressorNode(ctx, { threshold: -8, ratio: 12, attack: 0.003, release: 0.2 })
      limiter.connect(ctx.destination)
      out = limiter
    }
    if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 1000))])
    return ctx.state === 'running' ? ctx : null
  } catch {
    return null
  }
}

/** Toca una nota en el momento `when` del reloj de audio. Sin `length` queda sonando hasta que se suelte. */
export function playNote(midi: number, volume: number, when = 0, length = Infinity) {
  if (!ctx || !out || !buffers.size || volume <= 0) return
  const { from, rate } = nearest(midi, [...buffers.keys()])
  const at = Math.max(when, ctx.currentTime)
  const source = new AudioBufferSourceNode(ctx, { buffer: buffers.get(from)!, playbackRate: rate })
  const gain = new GainNode(ctx, { gain: volume })
  source.connect(gain).connect(out)
  source.start(at)
  if (Number.isFinite(length)) {
    gain.gain.setTargetAtTime(0, at + length, RELEASE)
    source.stop(at + length + RELEASE * 8)
  }
  const voice = { midi, gain, source }
  voices.add(voice)
  source.onended = () => voices.delete(voice)
}

/** Suelta todo lo que suena, menos las teclas que se siguen apretando. */
export function release(keep: number[] = []) {
  if (!ctx) return
  const now = ctx.currentTime
  for (const v of voices) {
    if (keep.includes(v.midi)) continue
    v.gain.gain.cancelScheduledValues(now)
    v.gain.gain.setTargetAtTime(0, now, RELEASE / 2)
    v.source.stop(now + RELEASE * 4)
    voices.delete(v)
  }
}
