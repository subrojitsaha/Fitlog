import { useState } from 'react'
import type { MealSlot } from '../lib/db'
import { friendlyDate, today } from '../lib/dates'
import { logNew } from './AddFood'
import { mealName, MealPick } from './MealPick'
import { ScanFood } from './ScanFood'
import { toast } from './ui'

/** Scan straight from the navigation: no list in between, so the meal is picked on the form. */
export function ScanToDiary({ files, date, meal: first }: { files: File[]; date: string; meal: MealSlot }) {
  const [meal, setMeal] = useState(first)
  const to = mealName(meal).toLowerCase()
  return (
    <ScanFood
      files={files}
      to={to}
      pick={
        <div className="card fe-meal">
          <span>{date === today() ? 'Meal' : `Meal, ${friendlyDate(date)}`}</span>
          <MealPick meal={meal} setMeal={setMeal} />
        </div>
      }
      onAdd={(f) => void logNew(f, date, meal).then(() => toast(`Added to ${to}`))}
    />
  )
}
