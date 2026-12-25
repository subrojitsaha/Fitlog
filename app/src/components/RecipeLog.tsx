import { useState } from 'react'
import { recipeGrams, recipeTotal, type MealSlot, type Recipe } from '../lib/db'
import { scale } from '../lib/nutrients'
import { logMeal } from './AddFood'
import { AmountField } from './AmountField'
import { AmountRows, mealName } from './MealPick'
import { servingStep, tidy } from './units'
import { SheetHead } from './SheetParts'
import { Segmented, useNav } from './ui'

/** Choose how much of a saved meal to add to the diary. */
export function RecipeLog({ recipe, date, meal }: { recipe: Recipe; date: string; meal: MealSlot }) {
  const nav = useNav()
  const weight = recipeGrams(recipe)
  /** A food without a known weight means the meal has none either. */
  const weighed = !recipe.items.some((i) => i.servings?.some((s) => s.guess))
  const [mode, setMode] = useState<'serving' | 'g'>('serving')
  const [value, setValue] = useState<number | undefined>(1)
  const grams = mode === 'g'
  const factor = grams ? (value ?? 0) / (weight || 1) : (value ?? 0)
  return (
    <div className="sheet-body">
      <SheetHead title={recipe.name} sub={recipe.items.map((i) => i.name).join(', ')} />
      {weighed && (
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
      )}
      <AmountField
        value={value}
        onChange={setValue}
        unit={mode}
        step={grams ? 10 : servingStep}
        least={grams ? 1 : 0.5}
        label={grams ? 'Amount, Grams' : 'Amount, Serving'}
        note={grams ? 'grams' : !weighed ? 'serving' : `${Math.round(tidy(factor * weight))}g in total`}
      />
      <AmountRows total={scale(recipeTotal(recipe), factor)} />
      <button
        className="primary-btn"
        disabled={factor <= 0}
        onClick={() => {
          void logMeal(recipe, factor, date, meal)
          nav.pop()
        }}
      >
        Add to {mealName(meal).toLowerCase()}
      </button>
    </div>
  )
}
