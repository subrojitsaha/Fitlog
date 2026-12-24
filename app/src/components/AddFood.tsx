import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { db, entryTotal, getSetting, recipeToEntries, save, uid, type MealSlot, type Recipe } from '../lib/db'
import { friendlyDate, today } from '../lib/dates'
import { useRecipes, useSetting } from '../lib/live'
import type { Nutrients } from '../lib/nutrients'
import { maybeSyncSheet, syncSheet } from '../lib/sheet'
import { FoodBrowser, Tray } from './FoodBrowser'
import { logFood, PortionSheet } from './FoodDetail'
import { LabelScan } from './LabelScan'
import { MealPick } from './MealPick'
import { QuickAdd } from './QuickAdd'
import { RecipeLog } from './RecipeLog'
import { Icon, PanelHeader, toast, useNav } from './ui'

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
  const sheetUrl = useSetting('sheetUrl', '')
  const hasKey = !!useSetting('anthropicKey', '')
  const [pulling, setPulling] = useState(false)
  useEffect(() => {
    // Foods added to the sheet should be here by the time you look.
    void getSetting('sheetUrl', '').then((u) => u && void maybeSyncSheet(5 * 1000))
  }, [])

  async function pullSheet() {
    setPulling(true)
    try {
      const r = await syncSheet()
      toast(r && (r.added || r.updated || r.logged) ? [r.added + r.updated && `${r.added + r.updated} food${r.added + r.updated === 1 ? '' : 's'}`, r.logged && `${r.logged} logged`].filter(Boolean).join(', ') + ' from your sheet' : 'Your sheet is up to date')
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not read the sheet')
    }
    setPulling(false)
  }

  const quickAdd = (name: string, per: Nutrients, to: MealSlot) =>
    save(db.entries, { id: uid(), date, meal: to, name, source: 'quick', amount: 1, unit: 'serving', gramsPerUnit: null, per, createdAt: Date.now(), updatedAt: 0 })

  return (
    <>
      <PanelHeader
        title="Add to diary"
        right={
          sheetUrl && (
            <button className={`back-btn sync-head${pulling ? ' spinning' : ''}`} aria-label="Pull new foods from your sheet" disabled={pulling} onClick={() => void pullSheet()}>
              <Icon name="sync" size={20} />
            </button>
          )
        }
      />
      <div className="panel-body st-page browse has-tray">
        <div className="add-to">
          <span>{date === today() ? 'Meal' : `Meal, ${friendlyDate(date).toLowerCase()}`}</span>
          <MealPick meal={meal} setMeal={setMeal} />
        </div>
        {hasKey && (
          <button className="ghost-btn wide" onClick={() => nav.push(<LabelScan date={date} meal={meal} />)}>
            <Icon name="camera" size={20} /> Scan a label
          </button>
        )}
        <FoodBrowser
          onAdd={(f, amount, unit) => void logFood(f, date, meal, amount, unit)}
          onOpen={(f) => nav.push(<PortionSheet food={f} meal={meal} onAdd={(amount, unit, to) => void logFood(f, date, to ?? meal, amount, unit)} />, { sheet: true })}
          onQuick={(typed) => nav.push(<QuickAdd name={typed} meal={meal} onAdd={(name, n, to) => void quickAdd(name, n, to ?? meal)} />, { sheet: true })}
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
