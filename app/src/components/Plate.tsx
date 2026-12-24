import type { Nutrients } from '../lib/nutrients'

const R = 118
const C = 2 * Math.PI * R

/**
 * The day's plate. The ring is calories eaten against the target; the glow inside
 * is mixed from where those calories came from: protein, carbs and fat.
 */
export function Plate({ t, goal }: { t: Nutrients; goal: number }) {
  const eaten = t.kcal ?? 0
  const left = goal - eaten
  const p = goal > 0 ? Math.min(1, eaten / goal) : 0
  const cals = { protein: (t.protein ?? 0) * 4, carbs: (t.carbs ?? 0) * 4, fat: (t.fat ?? 0) * 9 }
  const sum = cals.protein + cals.carbs + cals.fat
  // A macro that is present stays visible; the biggest one leads.
  const reach = (v: number) => (sum > 0 && v > 0 ? Math.round(46 + (v / sum) * 50) : 0)
  const glow = [
    ['26% 30%', 'var(--glow-protein)', reach(cals.protein)],
    ['74% 72%', 'var(--glow-carbs)', reach(cals.carbs)],
    ['24% 80%', 'var(--glow-fat)', reach(cals.fat)],
  ]
    .filter(([, , size]) => (size as number) > 0)
    .map(([at, color, size]) => `radial-gradient(circle at ${at}, ${color}, transparent ${size}%)`)
  const end = p * 2 * Math.PI - Math.PI / 2

  return (
    <div className="plate" role="img" aria-label={`${Math.round(eaten)} of ${goal} calories eaten, ${Math.round(Math.abs(left))} ${left >= 0 ? 'left' : 'over'}`}>
      <div className="plate-glow" style={{ backgroundImage: glow.join(', ') || undefined, opacity: sum > 0 ? 0.8 + p * 0.2 : 0 }} />
      <svg viewBox="0 0 260 260" aria-hidden="true">
        <defs>
          <linearGradient id="plate-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#E4DCFF" />
            <stop offset="1" stopColor="#8F75FF" />
          </linearGradient>
        </defs>
        <circle cx="130" cy="130" r={R} className="plate-track" />
        {p > 0 && (
          <>
            <circle cx="130" cy="130" r={R} className="plate-arc" stroke={left < 0 ? 'var(--over)' : 'url(#plate-ring)'} strokeDasharray={`${p * C} ${C}`} transform="rotate(-90 130 130)" />
            {p < 1 && <circle cx={130 + R * Math.cos(end)} cy={130 + R * Math.sin(end)} r="4" fill="#1a1230" />}
          </>
        )}
      </svg>
      <div className="plate-text">
        <b>{Math.round(Math.abs(left)).toLocaleString()}</b>
        <span>cal {left >= 0 ? 'left' : 'over'}</span>
        <small>
          {Math.round(eaten).toLocaleString()} of {goal.toLocaleString()} eaten
        </small>
      </div>
    </div>
  )
}
