import { useSyncExternalStore } from 'react'

export type MidiStatus = 'unsupported' | 'idle' | 'blocked' | 'waiting' | 'connected'
interface Snapshot {
  status: MidiStatus
  device: string
  held: number[]
}

let snap: Snapshot = {
  status: 'requestMIDIAccess' in navigator ? 'idle' : 'unsupported',
  device: '',
  held: [],
}
let access: MIDIAccess | null = null
const held = new Set<number>()
const listeners = new Set<() => void>()

function emit(next: Partial<Snapshot>) {
  snap = { ...snap, ...next }
  listeners.forEach((l) => l())
}

function onMessage(e: MIDIMessageEvent) {
  if (!e.data) return
  const [status, note, velocity] = e.data
  const kind = status & 0xf0
  // Muchos pianos, el P-45 entre ellos, avisan que se soltó una tecla con velocidad 0.
  if (kind === 0x90 && velocity > 0) held.add(note)
  else if (kind === 0x80 || kind === 0x90) held.delete(note)
  else return
  emit({ held: [...held].sort((a, b) => a - b) })
}

function refresh() {
  if (!access) return
  const inputs = [...access.inputs.values()].filter((i) => i.state === 'connected' && !/through/i.test(i.name ?? ''))
  inputs.forEach((i) => (i.onmidimessage = onMessage))
  if (!inputs.length) held.clear()
  emit({
    status: inputs.length ? 'connected' : 'waiting',
    device: inputs[0]?.name ?? '',
    held: [...held].sort((a, b) => a - b),
  })
}

export async function connectMidi() {
  if (snap.status === 'unsupported') return
  if (access) return refresh()
  try {
    access = await navigator.requestMIDIAccess()
    access.onstatechange = refresh
    refresh()
  } catch {
    emit({ status: 'blocked' })
  }
}

/** Si ya dio permiso antes, se conecta sin preguntar. */
export async function autoConnectMidi() {
  try {
    const p = await navigator.permissions.query({ name: 'midi' as PermissionName })
    if (p.state === 'granted') await connectMidi()
  } catch {
    // Sin consulta de permisos queda el botón Conectar piano.
  }
}

export const getMidi = () => snap
export function subscribeMidi(l: () => void) {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
export const useMidi = () => useSyncExternalStore(subscribeMidi, getMidi)
