/**
 * The quantum tracker's backdrop: fine strands and dots that trace a folded surface, drawn once
 * on a canvas behind the first screen, the "Why start now?" card and the closing card. Nothing
 * moves; it is drawn again only when its box changes size. The numbers are the design's.
 */
import { useEffect, useRef } from 'react'

export type WavesPlace = 'hero' | 'card' | 'closing'

/** Below this width the first screen stacks, and the waves fill the gap between its two parts */
const STACKED = 800
const STRANDS = 52
const DOT_ROWS = 40
/** Always the same stars */
const SEED = 20125

const bell = (x: number, middle: number, spread: number) =>
  Math.exp(-(((x - middle) / spread) ** 2))

function starDust() {
  let seed = SEED
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647
}

function draw(canvas: HTMLCanvasElement, place: WavesPlace) {
  const box = canvas.parentElement
  const context = canvas.getContext('2d')
  if (!box || !context || !canvas.clientWidth || !canvas.clientHeight) return
  const hero = place === 'hero'
  const stacked = hero && window.innerWidth <= STACKED
  // Down to a little below the top of the board
  const board = hero ? box.querySelector('.pq-board') : null
  canvas.style.height =
    stacked && board
      ? `${board.getBoundingClientRect().top - box.getBoundingClientRect().top + 28}px`
      : ''

  const w = canvas.clientWidth
  const h = canvas.clientHeight
  const scale = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = w * scale
  canvas.height = h * scale
  context.scale(scale, scale)

  const random = starDust()
  const span = hero && !stacked ? w * 0.62 : w
  const rise = hero
    ? stacked
      ? 79
      : Math.max(94, Math.min(135, h * 0.185))
    : place === 'card'
      ? 92
      : 123
  const floor = h - (stacked ? 46 : hero ? 63 : 32)

  /** The height of the surface at x, for the strand at depth t (0 to 1) of sheet k */
  const surface = (x: number, t: number, k: number) => {
    const u = x / span
    let y: number
    if (!hero) {
      y =
        0.26 +
        0.34 * Math.cos(2 * Math.PI * u + 1.8 * t + k * 0.55) +
        0.27 * Math.cos(12 * u + 0.9 * k - 1.1 * t) +
        0.08 * Math.cos(22 * u + 1.4 * t) -
        0.3 * t
    } else if (k === 0) {
      y =
        0.19 +
        0.78 * bell(u, 0.07 + 0.12 * t, 0.13 + 0.04 * t) -
        0.31 * bell(u, 0.36 - 0.04 * t, 0.17) +
        1.17 * bell(u, 0.73 - 0.13 * t, 0.13 + 0.06 * t) +
        0.12 * Math.sin(16 * u + 3 * t) +
        0.23 * t
    } else if (k === 1) {
      y =
        0.27 +
        0.41 * Math.cos(2.8 * Math.PI * u + 1.7 * t - 0.45) +
        0.16 * Math.sin(17 * u - 2 * t) -
        0.29 * t +
        0.27 * bell(u, 0.48, 0.12)
    } else {
      y =
        0.34 +
        0.62 * Math.sin(8 * u - 1.53 * t + 3.84) +
        0.25 * Math.cos(14 * u + 1.2 * t) +
        0.25 * t
    }
    if (hero && !stacked) {
      // Past the headline it turns into a calmer slope that runs on behind the board
      const mix = Math.min(1, Math.max(0, (u - 0.86) / 0.34))
      const slope =
        0.16 + 1.62 * bell(u, 1.47 + 0.06 * t, 0.22) + 0.29 * Math.sin(9 * u - t * 2) + k * 0.38
      y = y * (1 - mix) + slope * mix
      if (window.innerWidth >= 996) y = 0.57 * y + 0.04 + 0.36 * t
    }
    if (stacked) y *= 0.63
    return floor - rise * (y - 0.65 * t) + k * 5
  }
  /** Fainter under the buttons */
  const fade = (x: number) => (hero && !stacked ? 0.89 - 0.53 * bell(x / span, 0.39, 0.14) : 1)

  const glow = context.createRadialGradient(
    span * 0.65,
    floor - 16,
    10,
    span * 0.65,
    floor - 16,
    span * 0.41
  )
  glow.addColorStop(0, 'rgba(0,168,126,.105)')
  glow.addColorStop(1, 'rgba(0,133,101,0)')
  context.fillStyle = glow
  context.fillRect(0, 0, w, h)

  context.globalCompositeOperation = 'lighter'
  const green = context.createLinearGradient(0, 0, w, 0)
  green.addColorStop(0, '#37d591')
  green.addColorStop(0.18, '#18b88d')
  green.addColorStop(0.38, '#33dfbd')
  green.addColorStop(0.5, '#30cb9d')
  green.addColorStop(1, '#207c66')
  for (const { k, line, dot } of [
    { k: 2, line: 0.08, dot: 0.34 },
    { k: 1, line: 0.13, dot: 0.5 },
    { k: 0, line: 0.22, dot: 0.82 }
  ]) {
    context.strokeStyle = green
    context.fillStyle = green
    for (let strand = 0; strand <= STRANDS; strand++) {
      const t = strand / STRANDS
      context.globalAlpha = line * (1 - 0.67 * t)
      context.lineWidth = strand % 7 === 0 ? 0.95 : 0.57
      context.beginPath()
      for (let x = -1; x < w + 4; x += 3) context.lineTo(x, surface(x, t, k))
      context.stroke()
    }
    for (let row = 0; row < DOT_ROWS; row++) {
      const t = row / DOT_ROWS
      for (let x = 0; x < w; x += stacked ? 4.2 : 4.6) {
        const at = x + 5 * Math.cos(t * Math.PI + x * 0.01)
        const size = (0.33 + 0.8 * random()) * (1 - t * 0.5) * 1.4
        context.globalAlpha = dot * (0.52 + random() * 0.48) * fade(x)
        context.fillRect(at, surface(at, t, k), size, size)
      }
    }
  }
  for (let star = 0; star < w * 5; star++) {
    const x = random() * w
    const y = surface(x, random(), 0) + (random() + random() - 1) * rise * 1.55
    if (y < floor - rise * 2) continue
    const size = random() ** 4 * 1.55 + 0.34
    context.globalAlpha = random() * 0.55 * fade(x)
    context.fillStyle = random() > 0.15 ? '#37d5ae' : '#caffee'
    context.fillRect(x, y, size, size)
  }

  // Keep it clear of the words: it fades in below the note, or near the foot of a card
  context.globalAlpha = 1
  context.globalCompositeOperation = 'destination-in'
  const note = hero ? box.querySelector('.pq-notice') : null
  const clear = note
    ? note.getBoundingClientRect().bottom - canvas.getBoundingClientRect().top
    : h - 125
  const start = Math.max(0.33, Math.min(0.9, clear / h))
  const mask = context.createLinearGradient(0, 0, 0, h)
  mask.addColorStop(0, 'transparent')
  mask.addColorStop(start - 0.12, 'transparent')
  mask.addColorStop(start, '#0004')
  mask.addColorStop(Math.min(start + 0.069, 0.969), '#000')
  mask.addColorStop(0.974, '#0009')
  mask.addColorStop(1, 'transparent')
  context.fillStyle = mask
  context.fillRect(0, 0, w, h)
}

export function PqWaves({ place }: { place: WavesPlace }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const box = canvas?.parentElement
    if (!canvas || !box) return
    let frame = 0
    // Runs at first, when a hidden tab opens, on resizing and once the fonts have moved the words
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => draw(canvas, place))
    })
    observer.observe(box)
    for (const part of box.querySelectorAll('.pq-intro')) observer.observe(part)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(frame)
    }
  }, [place])
  return <canvas ref={ref} className="pq-waves" aria-hidden="true" />
}
