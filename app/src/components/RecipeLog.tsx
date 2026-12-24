import { useState } from 'react'
import { recipeGrams, recipeTotal, type MealSlot, type Recipe } from '../lib/db'
import { scale } from '../lib/nutrients'
import { logMeal } from './AddFood'
import { AmountField } from './AmountField'
import { AmountRows } from './MealPick'
import { servingStep, tidy } from './units'
import { Segmented, useNav } from './ui'

/** Choose how much of a saved meal to add to the diary. */
export function RecipeLog({ recipe, date, meal: initial }: { recipe: Recipe; date: string; meal: MealSlot }) {
  const nav = useNav()
  const weight = recipeGrams(recipe)
  const [mode, setMode] = useState<'serving' | 'g'>('serving')
  const [value, setValue] = useState<number | undefined>(1)
  const [meal, setMeal] = useState<MealSlot>(initial)
  const grams = mode === 'g'
  const factor = grams ? (value ?? 0) / (weight || 1) : (value ?? 0)
  return (
    <div className="sheet-body entry-sheet">
      <div className="sheet-title">
        <div>
          <h2>{recipe.name}</h2>
          <p>{recipe.items.map((i) => i.name).join(', ')}</p>
        </div>
      </div>
      <Segmented
        options={[
          { key: 'serving', label: 'Serving' },
          { key: 'g', label: 'Grams' },
        ]}
        value={mode}
        onChange={(m) => {
          if (m === mode) return
          setMode(m)
          setValue(m === 'g' ? Math.round(weight) : 1)
        }}
      />
      <AmountField
        value={value}
        onChange={setValue}
        step={grams ? 10 : servingStep}
        least={grams ? 1 : 0.5}
        label={grams ? 'Amount, Grams' : 'Amount, Serving'}
        note={grams ? 'grams' : `${Math.round(tidy(factor * weight))}g in total`}
      />
      <AmountRows total={scale(recipeTotal(recipe), factor)} meal={meal} setMeal={setMeal} />
      <button
        className="primary-btn"
        disabled={factor <= 0}
        onClick={() => {
          void logMeal(recipe, factor, date, meal)
          nav.pop()
        }}
      >
        Add to diary
      </button>
    </div>
  )
}
