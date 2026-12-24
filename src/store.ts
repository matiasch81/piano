import { useSyncExternalStore } from 'react'
import type { Naming } from './music'
import { emptyProgress, merge, parseProgress, type Filters, type Mode, type Progress } from './progress'

export interface Settings {
  naming: Naming
  focus: boolean
  limitMs: number
  modes: Mode[]
  filters: Filters
}
interface State {
  settings: Settings
  progress: Progress
}

const KEY = 'inversiones-v1'
export const ALL_ROOTS = Array.from({ length: 12 }, (_, i) => i)
const DEFAULTS: Settings = {
  naming: 'latin',
  focus: true,
  limitMs: 3000,
  modes: ['id'],
  filters: { positions: [1, 2], qualities: ['M', 'm'], roots: ALL_ROOTS },
}

function load(): State {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null')
    const settings = { ...DEFAULTS, ...raw?.settings }
    settings.filters = { ...DEFAULTS.filters, ...raw?.settings?.filters }
    return { settings, progress: parseProgress(raw?.progress) ?? emptyProgress() }
  } catch {
    return { settings: DEFAULTS, progress: emptyProgress() }
  }
}

let state = load()
const listeners = new Set<() => void>()

function set(next: Partial<State>) {
  state = { ...state, ...next }
  try {
    localStorage.setItem(KEY, JSON.stringify(state))
  } catch {
    // Sin almacenamiento local la sesión funciona igual, solo que no queda guardada acá.
  }
  listeners.forEach((l) => l())
}

export const getState = () => state
export const useStore = () =>
  useSyncExternalStore((l) => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, getState)

export const updateSettings = (s: Partial<Settings>) => set({ settings: { ...state.settings, ...s } })
export function setProgress(progress: Progress) {
  set({ progress })
  scheduleRemoteSave()
}
export const importProgress = (p: Progress) => setProgress(merge(state.progress, p))
export const resetProgress = () => setProgress({ resetAt: Date.now(), cards: {} })

// Copia en la cuenta cuando la app corre dentro de Claude. En GitHub Pages no existe y no hace nada.
interface RemoteDoc {
  get(): Promise<{ exists: boolean; data(): unknown; metadata?: { fromCache?: boolean } }>
  set(value: unknown): Promise<unknown>
}
let remote: RemoteDoc | null = null
let timer: ReturnType<typeof setTimeout> | undefined
let saving = false

export async function connectRemote() {
  try {
    const claude = (window as any).claude
    if (!claude?.use) return
    const [db, user] = await Promise.all([claude.use('db'), claude.use('user')])
    const id = await user?.id()
    if (!db || !id) return
    const doc: RemoteDoc = db.doc(`data/users/${id}/progress`)
    const snap = await doc.get()
    // Una respuesta de caché puede ser vieja: sin confirmación no se pisa lo guardado.
    if (snap.metadata?.fromCache) return
    const saved = snap.exists ? parseProgress(snap.data()) : null
    if (saved) set({ progress: merge(state.progress, saved) })
    remote = doc
    if (Object.keys(state.progress.cards).length) scheduleRemoteSave()
    document.addEventListener('visibilitychange', () => document.hidden && timer && void saveRemote())
  } catch (e) {
    console.warn('Sin copia en la cuenta', e)
  }
}

function scheduleRemoteSave() {
  if (!remote) return
  clearTimeout(timer)
  timer = setTimeout(saveRemote, 1500)
}

async function saveRemote() {
  clearTimeout(timer)
  timer = undefined
  if (!remote) return
  if (saving) return scheduleRemoteSave()
  saving = true
  try {
    await remote.set(state.progress)
  } catch (e) {
    console.warn('No se pudo guardar la copia', e)
  } finally {
    saving = false
  }
}
