import { expect, test } from 'vitest'
import { findMidiInput, openUsb, parsePackets, type UsbDevice } from './usbmidi'

const alt = (interfaceClass: number, interfaceSubclass: number, input = true) => ({
  alternateSetting: 0, interfaceClass, interfaceSubclass, interfaceProtocol: 0,
  endpoints: input ? [{ endpointNumber: 2, direction: 'in' as const, type: 'bulk', packetSize: 64 }] : [],
})
const config = (...alts: ReturnType<typeof alt>[]) => ({
  configurationValue: 1, interfaces: alts.map((a, interfaceNumber) => ({ interfaceNumber, alternates: [a] })),
})

test('lee notas y saltea el resto de los paquetes', () => {
  const bytes = [0x09, 0x90, 60, 80, 0x0f, 0xfe, 0, 0, 0x08, 0x80, 60, 0, 0, 0, 0, 0, 0x0b, 0xb0, 64, 127]
  expect(parsePackets(new DataView(new Uint8Array(bytes).buffer))).toEqual([[0x90, 60, 80], [0x80, 60, 0]])
})

test('prefiere la interfaz MIDI y descarta las de audio, que Chrome bloquea', () => {
  expect(findMidiInput(config(alt(255, 1, false), alt(255, 0), alt(255, 3)))?.number).toBe(2)
  expect(findMidiInput(config(alt(1, 3)))).toBeUndefined()
})

test('abre, entrega notas y avisa al desconectar', async () => {
  const packets = [new DataView(new Uint8Array([0x09, 0x90, 64, 70]).buffer)]
  const c = config(alt(255, 3))
  const d = {
    opened: false, configuration: null, configurations: [c],
    async open(this: any) { this.opened = true },
    async close(this: any) { this.opened = false },
    async selectConfiguration(this: any) { this.configuration = c },
    async claimInterface() {},
    async transferIn() {
      if (!packets.length) throw new Error('desconectado')
      return { status: 'ok', data: packets.shift() }
    },
  } as unknown as UsbDevice
  const notes: number[][] = []
  await new Promise<void>((done, fail) => openUsb(d, (n) => notes.push(n), done).catch(fail))
  expect(notes).toEqual([[0x90, 64, 70]])
  expect(d.opened).toBe(false)
})
