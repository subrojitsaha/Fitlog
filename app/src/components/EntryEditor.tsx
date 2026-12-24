import { useState } from 'react'
import { db, MEAL_SLOTS, save, type Entry, type MealSlot } from '../lib/db'
import { scale } from '../lib/nutrients'
import { AmountField } from './AmountField'
import { choice, isFine, servingStep, tidy, type Choice } from './units'
import { MealMacros } from './MealMacros'
import { Icon, Segmented, toast, useNav } from './ui'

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
  const fine = isFine(unit)
  const least = fine ? 1 : 0.5

  function changeUnit(i: number) {
    if (i === idx) return
    setIdx(i)
    // Start from a round amount: 100g, or one serving. Going back to the logged unit brings the logged amount back.
    if (i === found) setValue(tidy(entry.amount * choices[i].count))
    else setValue(isFine(choices[i].unit) ? 100 : choices[i].count)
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

      <AmountField
        value={value}
        onChange={setValue}
        step={fine ? 10 : servingStep}
        least={least}
        label={`Amount, ${choices[idx].name}`}
        note={unit.label === 'g' || choices.length === 1 || !unit.grams ? choices[idx].name.toLowerCase() : `${Math.round(amount * unit.grams)}g in total`}
      />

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
