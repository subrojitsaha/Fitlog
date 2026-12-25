import { MEAL_SLOTS, type MealSlot } from '../lib/db'
import type { Nutrients } from '../lib/nutrients'
import { MealArt } from './MealArt'
import { MealMacros } from './MealMacros'
import { Num } from './motion'
import { Icon } from './ui'

export const mealName = (m: MealSlot) => MEAL_SLOTS.find((x) => x.key === m)!.label

/** Guess the meal from the time of day, so the + button needs no extra choice. */
export function mealNow(): MealSlot {
  const h = new Date().getHours()
  if (h < 11) return 'breakfast'
  if (h < 16) return 'lunch'
  if (h < 19) return 'snacks'
  return 'dinner'
}

/** Which meal, as a word you tap to change. */
export function MealPick({ meal, setMeal, iconSize = 16 }: { meal: MealSlot; setMeal: (m: MealSlot) => void; iconSize?: number }) {
  return (
    <label className="es-pick">
      <select value={meal} onChange={(e) => setMeal(e.target.value as MealSlot)} aria-label="Meal">
        {MEAL_SLOTS.map((m) => (
          <option key={m.key} value={m.key}>
            {m.label}
          </option>
        ))}
      </select>
      <span key={meal} className="fade">
        {mealName(meal)}
      </span>
      <Icon name="chevron-down" size={iconSize} />
    </label>
  )
}

/** The bottom of an amount sheet: what it adds up to, and for a logged food the meal it is in. */
export function AmountRows({ total, meal, setMeal }: { total?: Nutrients; meal?: MealSlot; setMeal?: (m: MealSlot) => void }) {
  return (
    <div className="es-rows">
      {total && (
        <div className="es-row">
          <b><Num value={total.kcal ?? 0} /> cal</b>
          <MealMacros t={total} />
        </div>
      )}
      {meal && setMeal && (
        <div className="es-row es-meal">
          <MealArt key={meal} meal={meal} />
          <span>Meal</span>
          <MealPick meal={meal} setMeal={setMeal} />
        </div>
      )}
    </div>
  )
}
