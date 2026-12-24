import { useSyncExternalStore } from 'react'
import { describe, isStandardMidi, openUsb, usb, type UsbDevice } from './usbmidi'

export type MidiStatus = 'unsupported' | 'idle' | 'blocked' | 'waiting' | 'connected'
interface Snapshot {
  status: MidiStatus
  device: string
  held: number[]
  report: string[]
}

let snap: Snapshot = {
  status: 'requestMIDIAccess' in navigator ? 'idle' : 'unsupported',
  device: '',
  held: [],
  report: [],
}
let access: MIDIAccess | null = null
let direct: UsbDevice | null = null
let usbReport: string[] = []
const held = new Set<number>()
const listeners = new Set<() => void>()

function emit(next: Partial<Snapshot>) {
  snap = { ...snap, ...next }
  listeners.forEach((l) => l())
}

const onMessage = (e: MIDIMessageEvent) => e.data && onNote(e.data)

function onNote([status, note, velocity]: ArrayLike<number> & Iterable<number>) {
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
  const connected = inputs.length > 0 || direct !== null
  if (!connected) held.clear()
  emit({
    status: connected ? 'connected' : 'waiting',
    device: inputs[0]?.name ?? direct?.productName ?? '',
    report: buildReport(),
    held: [...held].sort((a, b) => a - b),
  })
}

function buildReport(): string[] {
  const ports = access ? [...access.inputs.values(), ...access.outputs.values()] : []
  return [
    navigator.userAgent,
    `MIDI: ${ports.length ? ports.map((p) => `${p.type} "${p.name}" ${p.state}`).join(', ') : 'Android no informa ningún dispositivo'}`,
    ...(usb ? usbReport : ['USB directo: este navegador no lo permite']),
  ]
}

export const canUseUsb = usb !== undefined

/** Segundo camino: hablar con el piano sin pasar por el MIDI de Android. Tiene que salir de un toque. */
export async function connectUsb() {
  if (!usb) return
  let device: UsbDevice
  try {
    device = await usb.requestDevice({ filters: [] })
  } catch (e) {
    usbReport = [`USB directo: no se eligió ningún dispositivo (${(e as Error).name})`]
    return refresh()
  }
  usbReport = describe(device)
  try {
    await openUsb(device, onNote, () => {
      direct = null
      held.clear()
      refresh()
    })
    direct = device
    usbReport.push('USB directo: conectado')
  } catch (e) {
    usbReport.push(`USB directo: falló, ${(e as Error).message}`)
    if (isStandardMidi(device)) usbReport.push('El piano es MIDI estándar: lo tendría que reconocer Android')
  }
  refresh()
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
