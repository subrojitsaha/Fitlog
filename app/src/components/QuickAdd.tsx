import { useState } from 'react'
import { withKcal, type Nutrients } from '../lib/nutrients'
import { AmountField } from './AmountField'
import { NumberInput, useNav } from './ui'

const MACROS = [
  ['protein', 'Protein'],
  ['carbs', 'Carbs'],
  ['fat', 'Fat'],
] as const

/** For food with no label or listing: the calories, and whatever else is known. */
export function QuickAdd({ name: typed = '', to, onAdd }: { name?: string; to: string; onAdd: (name: string, n: Nutrients) => void }) {
  const nav = useNav()
  const [name, setName] = useState(typed)
  const [n, setN] = useState<Nutrients>({})
  const set = (k: keyof Nutrients, v: number | undefined) =>
    setN((was) => {
      const next = { ...was }
      if (v == null) delete next[k]
      else next[k] = v
      return next
    })
  // Macros alone are enough: the calories follow from them until typed.
  const full = withKcal(n)
  return (
    <div className="sheet-body entry-sheet qa">
      <div className="sheet-title">
        <h2>Quick add</h2>
      </div>
      <AmountField value={full.kcal == null ? undefined : Math.round(full.kcal)} onChange={(v) => set('kcal', v)} step={50} least={0} label="Calories" note="calories" />
      <div className="qa-macros">
        {MACROS.map(([k, label]) => (
          <label key={k}>
            <span className="qa-in">
              <NumberInput value={n[k]} onChange={(v) => set(k, v)} placeholder="0" />
              <em>g</em>
            </span>
            <span>{label}</span>
          </label>
        ))}
      </div>
      <label className="fe-text qa-name">
        <span>Name</span>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" />
      </label>
      <button
        className="primary-btn"
        disabled={!full.kcal}
        onClick={() => {
          onAdd(name.trim() || 'Quick add', full)
          nav.pop()
        }}
      >
        Add to {to}
      </button>
    </div>
  )
}
