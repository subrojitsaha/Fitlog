import { useEffect, useRef } from 'react'

const LIGHTS = ['amber', 'blue', 'violet'] as const
const STOPS = 14
const SECONDS_PER_STOP = 6

function shuffled<T>(list: readonly T[]): T[] {
  const a = [...list]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

/** Point on a smooth closed curve through all the stops (Catmull-Rom), so a light never pauses or turns sharply. */
function along(stops: number[], at: number) {
  const n = stops.length
  const i = Math.floor(at)
  const u = at - i
  const [a, b, c, d] = [-1, 0, 1, 2].map((k) => stops[(i + k + n) % n])
  return 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u)
}

/** New random paths on every launch. At each stop the lights take different lanes, so they spread out instead of piling up in the middle. */
function randomPaths(): Keyframe[][] {
  const lanes = Array.from({ length: STOPS }, () => shuffled(LIGHTS.map((_, i) => i)))
  const samples = STOPS * 8
  return LIGHTS.map((_, light) => {
    const x = lanes.map((l) => l[light] * 50 + (Math.random() - 0.5) * 24)
    const y = lanes.map(() => 30 + Math.random() * 290)
    const size = lanes.map(() => 0.85 + Math.random() * 0.5)
    const turn = (Math.random() < 0.5 ? -1 : 1) * 360 * (2 + Math.floor(Math.random() * 2))
    return Array.from({ length: samples + 1 }, (_, s) => {
      const at = (s / samples) * STOPS
      return {
        transform: `translate(${along(x, at).toFixed(2)}vw, ${along(y, at).toFixed(1)}px) rotate(${((turn * s) / samples).toFixed(1)}deg) scale(${along(size, at).toFixed(3)})`,
      }
    })
  })
}

/**
 * The top of Home, Saved and the Diary: a purple base that falls into the dark canvas, with three soft lights wandering over it.
 * The top edge is one flat colour, the same one the status bar takes (see StatusBarTint in App), so there is no seam.
 * `soft` (Saved) and `faint` (Diary) keep the base and turn the lights down, for screens that are mostly text.
 */
export function SkyGlow({ level = 'full' }: { level?: 'full' | 'soft' | 'faint' }) {
  return (
    <div className={`sky-glow ${level}`} aria-hidden="true">
      <Lights />
    </div>
  )
}

/** The same lights, rising from the bottom of the Scan page behind the message box. While a photo is read they brighten and move faster. */
export function ScanGlow({ busy, off }: { busy: boolean; off: boolean }) {
  return (
    <div className={`scan-glow${busy ? ' busy' : ''}${off ? ' off' : ''}`} aria-hidden="true">
      <Lights pace={busy ? 5 : 1.5} />
    </div>
  )
}

function Lights({ pace = 1 }: { pace?: number }) {
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const paths = randomPaths()
    const runs = [...(box.current?.children ?? [])].map((el, i) => {
      const run = el.animate(paths[i], { duration: STOPS * SECONDS_PER_STOP * 1000, iterations: Infinity })
      if (still) run.pause()
      return run
    })
    return () => runs.forEach((r) => r.cancel())
  }, [])

  useEffect(() => {
    for (const el of box.current?.children ?? []) for (const run of el.getAnimations()) run.updatePlaybackRate(pace)
  }, [pace])

  return (
    <div className="sky-lights" ref={box}>
      {LIGHTS.map((k) => (
        <i key={k} className={k} />
      ))}
    </div>
  )
}
