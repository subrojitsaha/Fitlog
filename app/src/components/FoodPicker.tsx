import { useState } from 'react'
import type { Food, RecipeItem } from '../lib/db'
import { PortionSheet } from './FoodDetail'
import { FoodBrowser, Tray } from './FoodBrowser'
import type { Unit } from './units'
import { PanelHeader, useNav } from './ui'

/** Add foods to a saved meal, the same way as adding to the diary. */
export function FoodPicker({ onAdd }: { onAdd: (it: RecipeItem) => void }) {
  const nav = useNav()
  const [names, setNames] = useState<string[]>([])
  const put = (it: RecipeItem) => {
    onAdd(it)
    setNames((s) => [...s, it.name])
  }
  const add = (f: Food, amount: number, unit: Unit) => put({ foodId: f.id, name: f.name, brand: f.brand, grams: Math.round(amount * unit.grams * 100) / 100, unit: unit.label, n: f.n, servings: f.servings })
  return (
    <>
      <PanelHeader title="Add food" />
      <div className="panel-body st-page browse has-tray">
        <FoodBrowser
          onAdd={add}
          onOpen={(f) => nav.push(<PortionSheet food={f} to="meal" onAdd={(amount, unit) => add(f, amount, unit)} />, { sheet: true })}
          to="meal"
          // Unless it was saved, a new food lives in this meal only.
          onNew={({ food: f, amount, unit }) => put({ foodId: f.mine ? f.id : undefined, name: f.name, brand: f.brand, n: f.n, grams: Math.round(amount * unit.grams * 100) / 100, unit: unit.label, servings: f.servings, own: !f.mine || undefined })}
        />
      </div>
      <Tray title={`${names.length} added`} names={names} onDone={nav.pop} />
    </>
  )
}
