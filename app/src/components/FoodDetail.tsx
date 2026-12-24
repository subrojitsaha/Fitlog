import { useState } from 'react'
import { db, save, uid, type Entry, type Food, type MealSlot } from '../lib/db'
import { scale } from '../lib/nutrients'
import { AmountField } from './AmountField'
import { AmountRows } from './MealPick'
import { choice, GRAMS, isFine, servingStep, tidy, type Unit } from './units'
import { Icon, Segmented, toast, useNav } from './ui'

/** What + adds: the last portion logged, else one serving, else 100g. */
export function usualPortion(food: Food): { amount: number; unit: Unit } {
  const last = [...food.servings, GRAMS].find((u) => u.label === food.lastUnit)
  if (last && food.lastAmount) return { amount: food.lastAmount, unit: last }
  return onePortion(food)
}

export function onePortion(food: Food): { amount: number; unit: Unit } {
  return food.servings[0] ? { amount: 1, unit: food.servings[0] } : { amount: 100, unit: GRAMS }
}

export async function logFood(food: Food, date: string, meal: MealSlot, amount: number, unit: Unit) {
  const entry: Entry = {
    id: uid(),
    date,
    meal,
    name: food.name,
    sub: food.brand,
    source: food.source,
    refId: food.id,
    amount,
    unit: unit.label,
    gramsPerUnit: unit.grams,
    per: scale(food.n, unit.grams / 100),
    per100: food.n,
    servings: food.servings,
    createdAt: Date.now(),
    updatedAt: 0,
  }
  await save(db.entries, entry)
  // Remember the food for Recent, saving search results locally.
  const existing = await db.foods.get(food.id)
  await save(db.foods, { ...(existing ?? food), lastUsed: Date.now(), lastAmount: amount, lastUnit: unit.label })
  return entry
}

/** Choose how much of a food to add. With `meal` it also asks which meal of the day. */
export function PortionSheet({ food, meal: initialMeal, onAdd }: { food: Food; meal?: MealSlot; onAdd: (amount: number, unit: Unit, meal: MealSlot | undefined) => void }) {
  const nav = useNav()
  const [meal, setMeal] = useState(initialMeal)
  const [kept, setKept] = useState(food.mine)
  const choices = [...food.servings, GRAMS].map(choice)
  const usual = usualPortion(food)
  const first = Math.max(0, choices.findIndex((c) => c.unit.label === usual.unit.label))
  const [idx, setIdx] = useState(first)
  const { unit, count, name } = choices[idx]
  const [value, setValue] = useState<number | undefined>(tidy(usual.amount * count))
  const amount = (value ?? 0) / count
  const fine = isFine(unit)

  async function keep() {
    await save(db.foods, { ...food, mine: true })
    setKept(true)
    toast('Saved to My foods')
  }

  return (
    <div className="sheet-body entry-sheet">
      <div className="sheet-title">
        <div>
          <h2>{food.name}</h2>
          {food.brand && <p>{food.brand}</p>}
        </div>
        {!kept && (
          <button className="es-keep" aria-label="Save to My foods" onClick={keep}>
            <Icon name="bookmark" size={22} />
          </button>
        )}
      </div>
      {choices.length > 1 && (
        <Segmented
          options={choices.map((c, i) => ({ key: String(i), label: c.name }))}
          value={String(idx)}
          onChange={(k) => {
            const i = Number(k)
            if (i === idx) return
            setIdx(i)
            setValue(i === first ? tidy(usual.amount * choices[i].count) : isFine(choices[i].unit) ? 100 : choices[i].count)
          }}
        />
      )}
      <AmountField
        value={value}
        onChange={setValue}
        step={fine ? 10 : servingStep}
        least={fine ? 1 : 0.5}
        label={`Amount, ${name}`}
        note={unit.label === 'g' ? 'grams' : `${Math.round(amount * unit.grams)}g in total`}
      />
      <AmountRows total={scale(food.n, (amount * unit.grams) / 100)} meal={meal} setMeal={setMeal} />
      <button
        className="primary-btn"
        disabled={amount <= 0}
        onClick={() => {
          onAdd(amount, unit, meal)
          nav.pop()
        }}
      >
        {meal ? 'Add to diary' : 'Add to meal'}
      </button>
    </div>
  )
}
