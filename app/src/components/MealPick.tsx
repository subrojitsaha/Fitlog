import { MEAL_SLOTS, type MealSlot } from '../lib/db'
import type { Nutrients } from '../lib/nutrients'
import { MealMacros } from './MealMacros'
import { Icon } from './ui'

export const mealName = (m: MealSlot) => MEAL_SLOTS.find((x) => x.key === m)!.label

/** Which meal, as a word you tap to change. */
export function MealPick({ meal, setMeal }: { meal: MealSlot; setMeal: (m: MealSlot) => void }) {
  return (
    <label className="es-pick">
      <select value={meal} onChange={(e) => setMeal(e.target.value as MealSlot)} aria-label="Meal">
        {MEAL_SLOTS.map((m) => (
          <option key={m.key} value={m.key}>
            {m.label}
          </option>
        ))}
      </select>
      <span>{mealName(meal)}</span>
      <Icon name="chevron-down" size={16} />
    </label>
  )
}

/** The bottom of every amount sheet: what it adds up to, and the meal it goes in. */
export function AmountRows({ total, meal, setMeal }: { total?: Nutrients; meal?: MealSlot; setMeal?: (m: MealSlot) => void }) {
  return (
    <div className="es-rows">
      {total && (
        <div className="es-row">
          <b>{Math.round(total.kcal ?? 0)} cal</b>
          <MealMacros t={total} />
        </div>
      )}
      {meal && setMeal && (
        <div className="es-row">
          <span>Meal</span>
          <MealPick meal={meal} setMeal={setMeal} />
        </div>
      )}
    </div>
  )
}
