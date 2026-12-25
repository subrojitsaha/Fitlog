import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db, entryTotal, getSetting, recipeToEntries, save, uid, type MealSlot, type Recipe } from '../lib/db'
import { friendlyDate, today } from '../lib/dates'
import { useRecipes } from '../lib/live'
import { scale } from '../lib/nutrients'
import { maybeSyncSheet } from '../lib/sheet'
import { FoodBrowser, Tray } from './FoodBrowser'
import { logFood, PortionSheet } from './FoodDetail'
import { mealName, MealPick } from './MealPick'
import type { NewFood } from './FoodForm'
import { RecipeLog } from './RecipeLog'
import { Icon, useNav } from './ui'

export async function logMeal(recipe: Recipe, factor: number, date: string, meal: MealSlot) {
  // One diary entry per food, scaled to the amount chosen.
  for (const e of await recipeToEntries(recipe, factor, { date, meal })) await save(db.entries, e)
  await save(db.recipes, { ...recipe, lastUsed: Date.now() })
}

/** Put a food that isn't in any list into the diary. */
export async function logNew({ food, amount, unit, weighed }: NewFood, date: string, meal: MealSlot) {
  if (weighed || food.mine) return void (await logFood(food, date, meal, amount, unit))
  // Without a weight there is nothing to reuse: only the diary gets it.
  await save(db.entries, { id: uid(), date, meal, name: food.name, sub: food.brand, source: 'quick', amount, unit: unit.label, gramsPerUnit: null, per: scale(food.n, unit.grams / 100), createdAt: Date.now(), updatedAt: 0 })
}

export function AddFood({ date, meal: initialMeal }: { date: string; meal: MealSlot }) {
  const nav = useNav()
  const [meal, setMeal] = useState<MealSlot>(initialMeal)
  const opened = useRef(Date.now())
  const added = useLiveQuery(() => db.entries.where('date').equals(date).filter((e) => !e.deleted && e.createdAt >= opened.current).toArray(), [date]) ?? []
  const addedKcal = added.reduce((a, e) => a + (entryTotal(e).kcal ?? 0), 0)
  const recipes = useRecipes()
  const to = mealName(meal).toLowerCase()
  useEffect(() => {
    // Foods added to the sheet should be here by the time you look.
    void getSetting('sheetUrl', '').then((u) => u && void maybeSyncSheet(5 * 1000))
  }, [])

  return (
    <>
      <header className="panel-header meal-header">
        <button className="back-btn" onClick={nav.pop} aria-label="Back">
          <Icon name="chevron-left" size={24} />
        </button>
        <h1>
          <span className="sr-only">Add to </span>
          <MealPick meal={meal} setMeal={setMeal} iconSize={20} />
          {date !== today() && <small>{friendlyDate(date)}</small>}
        </h1>
      </header>
      <div className="panel-body st-page browse has-tray">
        <FoodBrowser
          onAdd={(f, amount, unit) => void logFood(f, date, meal, amount, unit)}
          onOpen={(f) => nav.push(<PortionSheet food={f} to={to} onAdd={(amount, unit) => void logFood(f, date, meal, amount, unit)} />, { sheet: true })}
          to={to}
          onNew={(f) => void logNew(f, date, meal)}
          meals={{
            list: recipes,
            onAdd: (r) => void logMeal(r, 1, date, meal),
            onOpen: (r) => nav.push(<RecipeLog recipe={r} date={date} meal={meal} />, { sheet: true }),
          }}
        />
      </div>
      <Tray kcal={addedKcal} names={added.map((e) => e.name)} onDone={nav.pop} />
    </>
  )
}
