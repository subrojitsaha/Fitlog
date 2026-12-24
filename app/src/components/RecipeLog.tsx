import { useState } from 'react'
import { db, MEAL_SLOTS, recipeGrams, recipeTotal, recipeToEntries, save, type MealSlot, type Recipe } from '../lib/db'
import { useRecipes } from '../lib/live'
import { scale } from '../lib/nutrients'
import { MacroPreview, NutrientTable } from './FoodDetail'
import { RecipeEditor } from './RecipeEditor'
import { Icon, NumberInput, Segmented, toast, useNav } from './ui'

export function RecipeLog({ recipe: opened, date, meal: initial }: { recipe: Recipe; date: string; meal: MealSlot }) {
  const nav = useNav()
  // Editing the meal from here shows up as soon as it's saved.
  const recipe = useRecipes().find((r) => r.id === opened.id) ?? opened
  const total = recipeTotal(recipe)
  const weight = recipeGrams(recipe)
  const [mode, setMode] = useState<'serving' | 'g'>('serving')
  const [amount, setAmount] = useState<number | undefined>(1)
  const [meal, setMeal] = useState<MealSlot>(initial)
  const perServing = total
  const per100 = scale(total, 100 / weight)
  const shown = mode === 'serving' ? scale(perServing, amount ?? 0) : scale(per100, (amount ?? 0) / 100)

  async function add() {
    if (!amount || amount <= 0) return
    // One diary entry per food, scaled to the amount chosen.
    const factor = mode === 'serving' ? amount : amount / (weight || 1)
    for (const e of await recipeToEntries(recipe, factor, { date, meal })) await save(db.entries, e)
    await save(db.recipes, { ...recipe, lastUsed: Date.now() })
    toast(`Added to ${MEAL_SLOTS.find((m) => m.key === meal)!.label}`)
    nav.pop()
  }

  return (
    <div className="sheet-body">
      <div className="sheet-title">
        <div>
          <h2>{recipe.name}</h2>
          <p>{recipe.items.map((i) => i.name).join(', ')}</p>
        </div>
        <button className="icon-btn" aria-label="Edit meal" onClick={() => nav.push(<RecipeEditor recipe={recipe} />)}>
          <Icon name="edit" size={18} />
        </button>
      </div>
        <MacroPreview n={shown} />
        <div className="field">
          <span>Log by</span>
          <Segmented
            options={[
              { key: 'serving', label: 'Servings' },
              { key: 'g', label: 'Grams' },
            ]}
            value={mode}
            onChange={(m) => {
              setMode(m)
              setAmount(m === 'serving' ? 1 : Math.round(weight))
            }}
          />
        </div>
        <label className="field">
          <span>{mode === 'serving' ? 'Servings' : 'Grams eaten'}</span>
          <NumberInput value={amount} onChange={setAmount} />
        </label>
        <div className="field">
          <span>Meal</span>
          <Segmented options={MEAL_SLOTS} value={meal} onChange={setMeal} />
        </div>
        <button className="primary-btn" onClick={add}>
          Add to diary
        </button>
        <NutrientTable n={shown} />
    </div>
  )
}
