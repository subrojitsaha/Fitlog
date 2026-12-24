import type { Nutrients } from '../lib/nutrients'

const MACROS = [
  ['protein', 'P', 'Protein'],
  ['carbs', 'C', 'Carbs'],
  ['fat', 'F', 'Fat'],
] as const

/** "P 13g  C 82g  F 8g": the short macro line. */
export function MealMacros({ t }: { t: Nutrients }) {
  return (
    <p className="mh-pcf">
      {MACROS.map(([key, short, name]) => (
        <span key={key} className={key}>
          <b aria-hidden="true">{short}</b>
          <span className="sr-only">{name}</span> {Math.round(t[key] ?? 0)}g
        </span>
      ))}
    </p>
  )
}
