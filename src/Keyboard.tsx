import { useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { isBlack, KEYS, KEYS_NARROW, mod12, noteName } from './music'

export type Tone = 'mark' | 'held' | 'root' | 'good' | 'bad'
export interface KeyMark {
  tone: Tone
  finger?: number
  label?: string
}
interface Props {
  marks: Record<number, KeyMark>
  onKey?: (n: number) => void
  count?: number
}

// Medidas de un piano real, en anchos de tecla blanca (23,5 mm): blanca de 150 mm de largo, negra de 13,7 x 95 mm.
const WHITE_LENGTH = 150 / 23.5
const BLACK_WIDTH = 13.7 / 23.5
const BLACK_WIDTH_TOUCH = 0.62
const BLACK_LENGTH = 95 / 150
// Si la pantalla es ancha y baja, las teclas se acortan hasta esta proporción para llenar el ancho.
// Punto medio entre la medida real (6,4) y el primer diseño, que las estiraba (2,7).
const WHITE_LENGTH_MIN = 4.5
const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
// Corrimiento de cada negra respecto de la unión entre blancas, como en un piano real.
const OFFSET: Record<number, number> = { 1: -0.09, 3: 0.09, 6: -0.12, 8: 0, 10: 0.12 }
const allKeys = Array.from({ length: KEYS }, (_, n) => n)
const whitesBefore = (n: number) => allKeys.slice(0, n).filter((k) => !isBlack(k)).length

// Mismo corte que --whites en style.css.
const wide = matchMedia('(min-width: 560px) and (min-height: 500px)')
const onWide = (l: () => void) => {
  wide.addEventListener('change', l)
  return () => wide.removeEventListener('change', l)
}
export const useKeyCount = () => useSyncExternalStore(onWide, () => (wide.matches ? KEYS : KEYS_NARROW))

export function Keyboard({ marks, onKey, count = KEYS }: Props) {
  const keys = allKeys.slice(0, count)
  const whites = (count / 12) * 7
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = box.current!
    const observer = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  const felt = 5
  // En el celular manda el dedo: las teclas ocupan siempre todo el ancho.
  const phone = count < KEYS
  const kw = phone ? size.w / whites : Math.min(size.w / whites, (size.h - felt) / WHITE_LENGTH_MIN)
  const h = Math.min(size.h, kw * WHITE_LENGTH + felt)
  const badge = Math.min(kw * 0.36, 17)

  const draw = (n: number) => {
    const black = isBlack(n)
    const w = black ? kw * (phone ? BLACK_WIDTH_TOUCH : BLACK_WIDTH) : kw
    const x = black ? (whitesBefore(n) + OFFSET[mod12(n)]) * kw - w / 2 : whitesBefore(n) * kw
    const len = black ? (h - felt) * BLACK_LENGTH : h - felt
    const m = marks[n]
    const cx = x + w / 2
    const name = noteName(NAMES[mod12(n)], 'latin')
    const press = () => onKey?.(n)
    return (
      <g
        key={n}
        className={`key ${black ? 'black' : 'white'} ${m?.tone ?? ''}`}
        data-key={n}
        role={onKey ? 'button' : undefined}
        tabIndex={onKey ? 0 : undefined}
        aria-label={onKey ? `${name}, octava ${Math.floor(n / 12) + 1}` : undefined}
        aria-pressed={onKey ? !!m : undefined}
        onPointerDown={onKey && press}
        onKeyDown={
          onKey &&
          ((e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              press()
            }
          })
        }
      >
        <rect className="body" x={x + (black ? 0 : 0.75)} y={felt - 4} width={Math.max(0, w - (black ? 0 : 1.5))} height={Math.max(0, len + 4)} rx={black ? 3 : 5} />
        {black && <rect className="shine" x={x + w * 0.16} y={felt} width={w * 0.68} height={Math.max(0, len - len * 0.11)} rx={2} />}
        {m?.label && (
          <text className="note" x={cx} y={felt + len - badge * 2.85} fontSize={Math.max(11, Math.min(kw * 0.36, 17))}>
            {m.label}
          </text>
        )}
        {m?.finger && (
          <>
            <circle className="dot" cx={cx} cy={felt + len - badge * 1.2} r={badge} />
            <text className="finger" x={cx} y={felt + len - badge * 1.2} fontSize={badge * 1.25}>
              {m.finger}
            </text>
          </>
        )}
      </g>
    )
  }

  return (
    <div className="keyboard" ref={box}>
      {size.w > 0 && (
        <svg width={kw * whites} height={h} role={onKey ? 'group' : 'img'} aria-label={`Teclado de piano de ${count / 12} octavas`}>
          {keys.filter((n) => !isBlack(n)).map(draw)}
          {keys.filter(isBlack).map(draw)}
          <rect className="felt" width={kw * whites} height={felt} />
        </svg>
      )}
    </div>
  )
}
