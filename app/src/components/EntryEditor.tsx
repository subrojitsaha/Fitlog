import { useState } from 'react'
import { db, MEAL_SLOTS, save, type Entry, type MealSlot } from '../lib/db'
import { scale } from '../lib/nutrients'
import type { Unit } from './FoodDetail'
import { MealMacros } from './MealMacros'
import { Icon, NumberInput, toast, useNav } from './ui'

/** "1 cup" reads as "cup" under the number. */
const unitName = (label: string) => (label === 'g' ? 'grams' : label.replace(/^1\s+/, ''))

/** A logged food: change how much was eaten or which meal it belongs to, or take it out of the diary. */
export function EntryEditor({ entry }: { entry: Entry }) {
  const nav = useNav()
  const [amount, setAmount] = useState<number | undefined>(entry.amount)
  const [meal, setMeal] = useState<MealSlot>(entry.meal)
  const units: Unit[] | null = entry.per100
    ? [...(entry.servings ?? []).map((s) => ({ label: s.label, grams: s.grams })), { label: 'g', grams: 1 }]
    : null
  const [unitIdx, setUnitIdx] = useState(() => {
    if (!units) return 0
    const i = units.findIndex((u) => u.label === entry.unit)
    return i < 0 ? units.length - 1 : i
  })
  const unit = units?.[unitIdx]
  const unitLabel = unit?.label ?? entry.unit
  const per = unit && entry.per100 ? scale(entry.per100, unit.grams / 100) : entry.per
  const total = scale(per, amount ?? 0)
  const stepBy = unitLabel === 'g' || unitLabel === 'ml' ? 10 : 0.5
  const step = (d: number) => setAmount(Math.round(((amount ?? 0) + d) * 100) / 100)

  function changeUnit(i: number) {
    if (!units) return
    // Keep the same weight when switching unit.
    const grams = (amount ?? 0) * units[unitIdx].grams
    setUnitIdx(i)
    setAmount(Math.round((grams / units[i].grams) * 10) / 10 || (units[i].label === 'g' ? 100 : 1))
  }

  async function update() {
    if (!amount || amount <= 0) return
    if (amount !== entry.amount || meal !== entry.meal || unitLabel !== entry.unit) {
      await save(db.entries, { ...entry, meal, amount, unit: unitLabel, gramsPerUnit: unit ? unit.grams : entry.gramsPerUnit, per })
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

      <div className="es-amount">
        <button className="es-step" aria-label="Less" disabled={(amount ?? 0) - stepBy <= 0} onClick={() => step(-stepBy)}>
          <Icon name="minus" size={22} />
        </button>
        <div className="es-value">
          <NumberInput value={amount} onChange={setAmount} className="es-input" label={`Amount in ${unitName(unitLabel)}`} />
          {units && units.length > 1 ? (
            <label className="es-pick">
              <select value={unitIdx} onChange={(e) => changeUnit(Number(e.target.value))} aria-label="Unit">
                {units.map((u, i) => (
                  <option key={i} value={i}>
                    {unitName(u.label)}
                    {u.label === 'g' || /\d/.test(unitName(u.label)) ? '' : ` (${Math.round(u.grams)}g)`}
                  </option>
                ))}
              </select>
              <span>{unitName(unitLabel)}</span>
              <Icon name="chevron-down" size={16} />
            </label>
          ) : (
            <span className="es-unit">{unitName(unitLabel)}</span>
          )}
        </div>
        <button className="es-step" aria-label="More" onClick={() => step(stepBy)}>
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

      <button className="primary-btn" onClick={update} disabled={!amount || amount <= 0}>
        Save
      </button>
    </div>
  )
}
