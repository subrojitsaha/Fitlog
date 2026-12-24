import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db, entryTotal, getSetting, recipeToEntries, save, uid, type MealSlot, type Recipe } from '../lib/db'
import { friendlyDate, today } from '../lib/dates'
import { useRecipes, useSetting } from '../lib/live'
import type { Nutrients } from '../lib/nutrients'
import { maybeSyncSheet } from '../lib/sheet'
import { FoodBrowser, Tray } from './FoodBrowser'
import { logFood, PortionSheet } from './FoodDetail'
import { LabelScan } from './LabelScan'
import { mealName, MealPick } from './MealPick'
import { QuickAdd } from './QuickAdd'
import { RecipeLog } from './RecipeLog'
import { Icon, useNav } from './ui'

export async function logMeal(recipe: Recipe, factor: number, date: string, meal: MealSlot) {
  // One diary entry per food, scaled to the amount chosen.
  for (const e of await recipeToEntries(recipe, factor, { date, meal })) await save(db.entries, e)
  await save(db.recipes, { ...recipe, lastUsed: Date.now() })
}

export function AddFood({ date, meal: initialMeal }: { date: string; meal: MealSlot }) {
  const nav = useNav()
  const [meal, setMeal] = useState<MealSlot>(initialMeal)
  const opened = useRef(Date.now())
  const added = useLiveQuery(() => db.entries.where('date').equals(date).filter((e) => !e.deleted && e.createdAt >= opened.current).toArray(), [date]) ?? []
  const addedKcal = added.reduce((a, e) => a + (entryTotal(e).kcal ?? 0), 0)
  const recipes = useRecipes()
  const to = mealName(meal).toLowerCase()
  const hasKey = !!useSetting('anthropicKey', '')
  useEffect(() => {
    // Foods added to the sheet should be here by the time you look.
    void getSetting('sheetUrl', '').then((u) => u && void maybeSyncSheet(5 * 1000))
  }, [])

  const quickAdd = (name: string, per: Nutrients) =>
    save(db.entries, { id: uid(), date, meal, name, source: 'quick', amount: 1, unit: 'serving', gramsPerUnit: null, per, createdAt: Date.now(), updatedAt: 0 })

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
        {hasKey && (
          <button className="ghost-btn wide" onClick={() => nav.push(<LabelScan date={date} meal={meal} />)}>
            <Icon name="camera" size={20} /> Scan a label
          </button>
        )}
        <FoodBrowser
          onAdd={(f, amount, unit) => void logFood(f, date, meal, amount, unit)}
          onOpen={(f) => nav.push(<PortionSheet food={f} to={to} onAdd={(amount, unit) => void logFood(f, date, meal, amount, unit)} />, { sheet: true })}
          onQuick={(typed) => nav.push(<QuickAdd name={typed} to={to} onAdd={(name, n) => void quickAdd(name, n)} />, { sheet: true })}
          meals={{
            list: recipes,
            onAdd: (r) => void logMeal(r, 1, date, meal),
            onOpen: (r) => nav.push(<RecipeLog recipe={r} date={date} meal={meal} />, { sheet: true }),
          }}
        />
      </div>
      <Tray title={`${added.length} added, ${Math.round(addedKcal)} cal`} names={added.map((e) => e.name)} onDone={nav.pop} />
    </>
  )
}
