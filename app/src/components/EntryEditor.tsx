import { useState } from 'react'
import { db, MEAL_SLOTS, save, type Entry, type MealSlot } from '../lib/db'
import { scale } from '../lib/nutrients'
import type { Unit } from './FoodDetail'
import { MealMacros } from './MealMacros'
import { Icon, NumberInput, Segmented, toast, useNav } from './ui'

interface Choice {
  unit: Unit
  name: string
  /** Pieces in one serving: "2 slices" is entered as slices, so 2 on screen is 1 serving. */
  count: number
}

function choice(unit: Unit): Choice {
  if (unit.label === 'g') return { unit, name: 'Grams', count: 1 }
  const [, n, rest] = unit.label.match(/^(\d+(?:\.\d+)?)\s+(\D.*)$/) ?? [, '1', unit.label]
  const name = rest === 'ml' ? rest : rest[0].toUpperCase() + rest.slice(1)
  return { unit, name, count: Number(n) || 1 }
}

const tidy = (v: number) => Math.round(v * 100) / 100

/** A logged food: change how much was eaten or which meal it belongs to, or take it out of the diary. */
export function EntryEditor({ entry }: { entry: Entry }) {
  const nav = useNav()
  const [meal, setMeal] = useState<MealSlot>(entry.meal)
  const choices: Choice[] = entry.per100
    ? [...(entry.servings ?? []).map((s) => ({ label: s.label, grams: s.grams })), { label: 'g', grams: 1 }].map(choice)
    : [choice({ label: entry.unit, grams: entry.gramsPerUnit ?? 0 })]
  const found = choices.findIndex((c) => c.unit.label === entry.unit)
  const first = found < 0 ? choices.length - 1 : found
  const [idx, setIdx] = useState(first)
  const { unit, count } = choices[idx]
  // What the field shows, in the chosen unit.
  const [value, setValue] = useState<number | undefined>(() => tidy((entry.amount * (found < 0 ? entry.gramsPerUnit ?? 1 : 1)) * choices[first].count))
  const amount = (value ?? 0) / count
  const per = entry.per100 ? scale(entry.per100, unit.grams / 100) : entry.per
  const total = scale(per, amount)
  const fine = unit.label === 'g' || unit.label === 'ml'
  const least = fine ? 1 : 0.5

  function step(dir: 1 | -1) {
    const v = value ?? 0
    if (fine) setValue(tidy(Math.max(least, v + dir * 10)))
    else if (dir > 0) setValue(v < 1 ? 1 : tidy(v + 1))
    else setValue(Math.max(least, tidy(v - 1)))
  }

  function changeUnit(i: number) {
    if (i === idx) return
    setIdx(i)
    // Start from a round amount: 100g, or one serving. Going back to the logged unit brings the logged amount back.
    if (i === found) setValue(tidy(entry.amount * choices[i].count))
    else setValue(choices[i].unit.label === 'g' || choices[i].unit.label === 'ml' ? 100 : choices[i].count)
  }

  async function update() {
    if (amount <= 0) return
    const changed = Math.abs(amount - entry.amount) > 0.005 || unit.label !== entry.unit
    if (changed || meal !== entry.meal) {
      const portion = changed ? { amount, unit: unit.label, gramsPerUnit: entry.per100 ? unit.grams : entry.gramsPerUnit, per } : {}
      await save(db.entries, { ...entry, meal, ...portion })
      toast('Updated')
    }
    nav.pop()
  }

  async function remove() {
    await save(db.entries, { ...entry, deleted: true })
    toast(`Removed ${entry.name}`, { label: 'Undo', run: () => void save(db.entries, { ...entry, deleted: false }) })
    nav.pop()
  }

  return (
    <div className="sheet-body entry-sheet">
      <div className="sheet-title">
        <div>
          <h2>{entry.name}</h2>
          {entry.sub && <p>{entry.sub}</p>}
        </div>
        <button className="es-del" aria-label="Remove from diary" onClick={remove}>
          <Icon name="trash" size={20} />
        </button>
      </div>

      {choices.length > 1 && (
        <Segmented options={choices.map((c, i) => ({ key: String(i), label: c.name }))} value={String(idx)} onChange={(k) => changeUnit(Number(k))} />
      )}

      <div className="es-amount">
        <button className="es-step" aria-label="Less" disabled={(value ?? 0) <= least} onClick={() => step(-1)}>
          <Icon name="minus" size={22} />
        </button>
        <div className="es-value">
          <NumberInput value={value} onChange={setValue} className="es-input" label={`Amount, ${choices[idx].name}`} />
          <span className="es-unit">
            {unit.label === 'g' || choices.length === 1 || !unit.grams ? choices[idx].name.toLowerCase() : `${Math.round(amount * unit.grams)}g in total`}
          </span>
        </div>
        <button className="es-step" aria-label="More" onClick={() => step(1)}>
          <Icon name="plus" size={22} />
        </button>
      </div>

      <div className="es-rows">
        <div className="es-row">
          <b>{Math.round(total.kcal ?? 0)} cal</b>
          <MealMacros t={total} />
        </div>
        <div className="es-row">
          <span>Meal</span>
          <label className="es-pick">
            <select value={meal} onChange={(e) => setMeal(e.target.value as MealSlot)} aria-label="Meal">
              {MEAL_SLOTS.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
            <span>{MEAL_SLOTS.find((m) => m.key === meal)!.label}</span>
            <Icon name="chevron-down" size={16} />
          </label>
        </div>
      </div>

      <button className="primary-btn" onClick={update} disabled={amount <= 0}>
        Save
      </button>
    </div>
  )
}
