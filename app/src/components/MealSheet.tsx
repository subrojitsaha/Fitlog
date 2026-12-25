import { useState, type ReactNode } from 'react'
import { friendlyDate, today } from '../lib/dates'
import { MEAL_SLOTS, type MealSlot } from '../lib/db'
import { totals, useEntries } from '../lib/stats'
import { MealArt } from './MealArt'
import { mealName, mealNow } from './MealPick'
import { KeepSwitch, SheetHead } from './SheetParts'
import { Fold } from './motion'
import { Icon, NumberInput, useNav } from './ui'

/** What saving to My foods still needs, asked for in the sheet when the switch is turned on. */
export interface Missing {
  name: boolean
  /** The serving nobody gave a weight for, like "1 pack". */
  serving?: string
}
export interface Details {
  name?: string
  grams?: number
}

/** The last step of adding: which meal. The likely one is already picked, so most days it is one tap on the button. */
export function MealSheet({ date, about, saved, missing, onPick }: { date: string; about: ReactNode; saved: boolean; missing: Missing; onPick: (meal: MealSlot, keep: boolean, details: Details) => void }) {
  const nav = useNav()
  const entries = useEntries(date)
  const [meal, setMeal] = useState<MealSlot>(mealNow)
  const [keep, setKeep] = useState(false)
  const [name, setName] = useState('')
  const [grams, setGrams] = useState<number>()
  const [error, setError] = useState('')

  function add() {
    if (keep && missing.name && !name.trim()) return setError('Give it a name to save it.')
    if (keep && missing.serving && !grams) return setError(`Enter what ${missing.serving} weighs to save it.`)
    nav.pop()
    onPick(meal, keep, keep ? { name: name.trim() || undefined, grams } : {})
  }
  return (
    <div className="sheet-body">
      <SheetHead
        title="Add to diary"
        sub={
          <>
            {about}
            {date !== today() && `, ${friendlyDate(date)}`}
          </>
        }
      />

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

      {/* Always in the same place, so it never looks like it went missing. */}
      {saved ? (
        <div className="fe-keep">
          <Icon name="bookmark" size={22} />
          <span>Already in My foods</span>
          <Icon name="check" size={22} />
        </div>
      ) : (
        <div className="ms-keep" onChange={() => setError('')}>
          <KeepSwitch label="Also save to My foods" on={keep} onChange={setKeep} />
          {(missing.name || missing.serving) && (
            <Fold open={keep}>
              {missing.name && (
                <label className="ms-ask">
                  <span>Name</span>
                  <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Food name" />
                </label>
              )}
              {missing.serving && (
                <label className="ms-ask">
                  <span>{missing.serving} weighs</span>
                  <NumberInput value={grams} onChange={setGrams} placeholder="0" />
                  <em>g</em>
                </label>
              )}
              <Fold open={!!error}>
                <p className="st-note bad" role="alert">
                  {error}
                </p>
              </Fold>
            </Fold>
          )}
        </div>
      )}

      <button
        className="primary-btn"
        onClick={add}
      >
        Add to{' '}
        <span key={meal} className="fade">
          {mealName(meal).toLowerCase()}
        </span>
      </button>
    </div>
  )
}
