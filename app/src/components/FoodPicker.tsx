import { useState } from 'react'
import type { Food, RecipeItem } from '../lib/db'
import { PortionSheet } from './FoodDetail'
import { FoodBrowser, Tray } from './FoodBrowser'
import { QuickAdd } from './QuickAdd'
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
          // Typed values belong to this meal only. They count as one serving of 100g, so the amount can still be changed.
          onQuick={(typed) =>
            nav.push(<QuickAdd name={typed} to="meal" onAdd={(name, n) => put({ name, n, grams: 100, unit: '1 serving', servings: [{ label: '1 serving', grams: 100 }], own: true })} />, { sheet: true })
          }
        />
      </div>
      <Tray title={`${names.length} added`} names={names} onDone={nav.pop} />
    </>
  )
}
