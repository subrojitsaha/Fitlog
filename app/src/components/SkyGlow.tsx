import { useEffect, useRef } from 'react'
import { totals, useEntries } from '../lib/stats'

const LIGHTS = ['violet', 'fat', 'protein', 'orange', 'sun'] as const
const STOPS = 14
const SECONDS_PER_STOP = 5.5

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
    const x = lanes.map((l) => 4 + l[light] * 23 + (Math.random() - 0.5) * 14)
    const y = lanes.map(() => 10 + Math.random() * 180)
    const size = lanes.map(() => 0.85 + Math.random() * 0.5)
    const turn = (Math.random() < 0.5 ? -1 : 1) * 360 * (3 + Math.floor(Math.random() * 2))
    return Array.from({ length: samples + 1 }, (_, s) => {
      const at = (s / samples) * STOPS
      return {
        transform: `translate(${along(x, at).toFixed(2)}vw, ${along(y, at).toFixed(1)}px) rotate(${((turn * s) / samples).toFixed(1)}deg) scale(${along(size, at).toFixed(3)})`,
      }
    })
  })
}

/**
 * Light from above the screen. The top edge is one flat colour, the same one the status bar takes
 * (see StatusBarTint in App), so there is no seam. Below it, coloured lights wander on random paths.
 * Green, gold and blue get stronger with that macro's share of the day's calories.
 */
export function SkyGlow({ date }: { date: string }) {
  const t = totals(useEntries(date))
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

  const cals = { protein: (t.protein ?? 0) * 4, sun: (t.carbs ?? 0) * 4, fat: (t.fat ?? 0) * 9 }
  const sum = cals.protein + cals.sun + cals.fat
  const strength = (k: (typeof LIGHTS)[number]) => (k in cals ? 0.6 + (sum > 0 ? 0.4 * (cals[k as keyof typeof cals] / sum) : 0.1) : 0.8)

  return (
    <div className="sky-glow" aria-hidden="true">
      <div className="sky-lights" ref={box}>
        {LIGHTS.map((k) => (
          <i key={k} className={k} style={{ opacity: strength(k) }} />
        ))}
      </div>
    </div>
  )
}
