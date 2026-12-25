import { useState, type ReactNode } from 'react'
import { friendlyDate, today } from '../lib/dates'
import { MEAL_SLOTS, type MealSlot } from '../lib/db'
import { totals, useEntries } from '../lib/stats'
import { MealArt } from './MealArt'
import { mealName, mealNow } from './MealPick'
import { Icon, useNav } from './ui'

/** The last step of adding: which meal. The likely one is already picked, so most days it is one tap on the button. */
export function MealSheet({ date, about, canKeep, onPick }: { date: string; about: ReactNode; canKeep: boolean; onPick: (meal: MealSlot, keep: boolean) => void }) {
  const nav = useNav()
  const entries = useEntries(date)
  const [meal, setMeal] = useState<MealSlot>(mealNow)
  const [keep, setKeep] = useState(false)
  return (
    <div className="sheet-body ms">
      <header>
        <h2>Add to diary</h2>
        <p>
          {about}
          {date !== today() && `, ${friendlyDate(date)}`}
        </p>
      </header>

      <div className="ms-meals" role="radiogroup" aria-label="Meal">
        {MEAL_SLOTS.map((m) => {
          const kcal = Math.round(totals(entries.filter((e) => e.meal === m.key)).kcal ?? 0)
          return (
            <button key={m.key} role="radio" aria-checked={m.key === meal} onClick={() => setMeal(m.key)}>
              <MealArt meal={m.key} />
              <i aria-hidden>
                <Icon name="check" size={14} />
              </i>
              <b>{m.label}</b>
              <span>{kcal ? `${kcal} cal` : 'Nothing yet'}</span>
            </button>
          )
        })}
      </div>

      {canKeep && (
        <label className="fe-keep">
          <Icon name="bookmark" size={22} />
          <span>Also save to My foods</span>
          <input type="checkbox" role="switch" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
          <i aria-hidden />
        </label>
      )}

      <button
        className="primary-btn"
        onClick={() => {
          nav.pop()
          onPick(meal, keep)
        }}
      >
        Add to{' '}
        <span key={meal} className="fade">
          {mealName(meal).toLowerCase()}
        </span>
      </button>
    </div>
  )
}
