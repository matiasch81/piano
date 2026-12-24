/**
 * Lectura directa de un piano por WebUSB, para cuando Android no lo reconoce como dispositivo MIDI:
 * solo registra los que se declaran de clase audio, y algunos Yamaha se declaran de clase propia (255).
 */
interface Endpoint { endpointNumber: number; direction: 'in' | 'out'; type: string; packetSize: number }
interface Alternate {
  alternateSetting: number
  interfaceClass: number
  interfaceSubclass: number
  interfaceProtocol: number
  endpoints: Endpoint[]
}
interface Interface { interfaceNumber: number; alternates: Alternate[] }
interface Configuration { configurationValue: number; interfaces: Interface[] }
export interface UsbDevice {
  vendorId: number
  productId: number
  productName?: string
  manufacturerName?: string
  opened: boolean
  configuration: Configuration | null
  configurations: Configuration[]
  open(): Promise<void>
  close(): Promise<void>
  selectConfiguration(n: number): Promise<void>
  claimInterface(n: number): Promise<void>
  selectAlternateInterface(n: number, alt: number): Promise<void>
  transferIn(endpoint: number, length: number): Promise<{ status?: string; data?: DataView }>
  clearHalt(direction: 'in' | 'out', endpoint: number): Promise<void>
}
interface Usb {
  requestDevice(o: { filters: { vendorId?: number }[] }): Promise<UsbDevice>
}
export const usb: Usb | undefined = (navigator as any).usb

const AUDIO = 1
const VENDOR = 255
const MIDI_STREAMING = 3
const hex = (n: number) => n.toString(16).padStart(4, '0')

/** Entrada de datos que parece MIDI, entre las que Chrome deja usar. */
export function findMidiInput(config: Configuration) {
  const found = config.interfaces.flatMap((i) =>
    i.alternates.flatMap((alt) => {
      const input = alt.endpoints.find((e) => e.direction === 'in' && e.type !== 'isochronous')
      return alt.interfaceClass === VENDOR && input ? [{ number: i.interfaceNumber, alt, input }] : []
    }),
  )
  return found.find((f) => f.alt.interfaceSubclass === MIDI_STREAMING) ?? found[0]
}

/** Bytes de cada mensaje según el código que abre el paquete USB MIDI. Solo interesan las notas. */
export function parsePackets(data: DataView): number[][] {
  const out: number[][] = []
  for (let i = 0; i + 3 < data.byteLength; i += 4) {
    const code = data.getUint8(i) & 0x0f
    if (code === 8 || code === 9) out.push([data.getUint8(i + 1), data.getUint8(i + 2), data.getUint8(i + 3)])
  }
  return out
}

export function describe(d: UsbDevice): string[] {
  const parts = d.configurations.flatMap((c) =>
    c.interfaces.flatMap((i) =>
      i.alternates.map((a) => {
        const ends = a.endpoints.map((e) => `${e.direction} ${e.endpointNumber} ${e.type} ${e.packetSize}`).join(', ')
        return `  interfaz ${i.interfaceNumber}.${a.alternateSetting}: clase ${a.interfaceClass}/${a.interfaceSubclass}/${a.interfaceProtocol} [${ends}]`
      }),
    ),
  )
  return [`USB: ${d.manufacturerName ?? ''} ${d.productName ?? 'sin nombre'} (${hex(d.vendorId)}:${hex(d.productId)})`, ...parts]
}

export const isStandardMidi = (d: UsbDevice) =>
  d.configurations.some((c) =>
    c.interfaces.some((i) => i.alternates.some((a) => a.interfaceClass === AUDIO && a.interfaceSubclass === MIDI_STREAMING)),
  )

/** Abre el piano y entrega cada nota hasta que se desconecta. */
export async function openUsb(d: UsbDevice, onNote: (bytes: number[]) => void, onClose: () => void) {
  await d.open()
  try {
    if (!d.configuration) await d.selectConfiguration(d.configurations[0].configurationValue)
    const midi = findMidiInput(d.configuration!)
    if (!midi) throw new Error('no hay una entrada que Chrome permita leer')
    await d.claimInterface(midi.number)
    if (midi.alt.alternateSetting) await d.selectAlternateInterface(midi.number, midi.alt.alternateSetting)
    void listen(d, midi.input, onNote).finally(onClose)
  } catch (e) {
    await d.close().catch(() => {})
    throw e
  }
}

async function listen(d: UsbDevice, input: Endpoint, onNote: (bytes: number[]) => void) {
  try {
    while (d.opened) {
      const { status, data } = await d.transferIn(input.endpointNumber, input.packetSize)
      if (status === 'stall') await d.clearHalt('in', input.endpointNumber)
      else if (data) parsePackets(data).forEach(onNote)
    }
  } catch {
    // Se desenchufó o se apagó el piano.
    await d.close().catch(() => {})
  }
}
