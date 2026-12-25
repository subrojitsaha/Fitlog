import { useState, type ReactNode } from 'react'
import { db, itemServing, reweighInMeals, STAND_IN, save, softDelete, uid, type Food, type RecipeItem, type Serving } from '../lib/db'
import { renameInSheet, sheetFoodId } from '../lib/sheet'
import { NUTRIENT_GROUPS, NUTRIENTS, scale, withKcal, type NutrientKey, type Nutrients } from '../lib/nutrients'
import { Cta } from './Cta'
import { AmountField } from './AmountField'
import { amountNote, choice, isFine, many, servingStep, tidy, unitsOf } from './units'
import { Fold } from './motion'
import { Icon, NumberInput, PanelHeader, Segmented, toast, useNav } from './ui'

export const MAIN: NutrientKey[] = ['kcal', 'protein', 'carbs', 'fat']

export function NutrientLine({ k, value, onChange }: { k: NutrientKey; value: number | undefined; onChange: (v: number | undefined) => void }) {
  const d = NUTRIENTS.find((x) => x.key === k)!
  return (
    <label className="st-line fe-line">
      <span>{d.label}</span>
      {/* Whole calories and one decimal from 10g up, as in every list. What is typed stays as typed. */}
      <NumberInput value={value} onChange={onChange} placeholder="0" digits={k === 'kcal' ? 0 : (value ?? 0) >= 10 ? 1 : 2} />
      <em>{d.unit}</em>
    </label>
  )
}

/** A food inside a meal. Whatever changes here goes back to the meal; the saved food stays as it is. */
interface InMeal {
  item: RecipeItem
  onDone: (it: RecipeItem) => void
}

export function FoodEditor({ food, onSaved, inMeal }: { food?: Food; onSaved?: (f: Food) => void; inMeal?: InMeal }) {
  const nav = useNav()
  const [name, setName] = useState(food?.name ?? '')
  const [brand, setBrand] = useState(food?.brand ?? '')
  // A food without a serving still offers "Pack": it becomes real once it has a weight.
  const [servings, setServings] = useState<Serving[]>(food?.servings.length ? food.servings : [{ label: '1 pack', grams: 0 }])
  const choices = unitsOf(servings).map(choice)
  // Opens on the serving, the same amount the Saved list shows.
  const [idx, setIdx] = useState(() => {
    if (!food?.servings.length) return servings.length
    const at = inMeal ? itemServing(inMeal.item, food.servings) : food.servings[0]
    return at ? food.servings.indexOf(at) : servings.length
  })
  const { unit, count } = choices[idx]
  const isG = idx === servings.length
  const [value, setValue] = useState<number | undefined>(inMeal ? tidy((inMeal.item.grams / unit.grams) * count) : isFine(unit) ? 100 : count)
  /** Grams the numbers below are for. */
  const basis = ((value ?? 0) / count) * unit.grams
  // An existing food keeps its values per 100g and shows them for the chosen amount.
  // A new one keeps what is typed, since the amount says what the label's numbers are for.
  const [raw, setRaw] = useState<Nutrients>(food?.n ?? {})
  const shown = food ? scale(raw, basis / 100) : raw
  const setNutrient = (k: NutrientKey, v: number | undefined) => {
    const next = { ...raw }
    if (v == null) delete next[k]
    else next[k] = food ? (v * 100) / basis : v
    setRaw(next)
  }
  const patchServing = (change: Partial<Serving>) => setServings(servings.map((s, i) => (i === idx ? { ...s, ...change } : s)))
  /** Saying what a serving weighs for the first time leaves its values as they are: only the grams behind them change. */
  function setWeight(v: number | undefined) {
    if (!food?.servings[idx]?.guess) return patchServing({ grams: v ?? 0 })
    const grams = v || STAND_IN
    setRaw(scale(raw, unit.grams / grams))
    patchServing({ grams, guess: v ? undefined : true })
  }
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function submit() {
    if (saving) return
    setSaving(true)
    try {
      await doSubmit()
    } finally {
      setSaving(false)
    }
  }

  async function doSubmit() {
    if (!name.trim()) return setError('Give the food a name.')
    if (!food && !(basis > 0)) return setError(isG ? 'Enter the amount in grams.' : `Enter what ${unit.label || 'one serving'} weighs.`)
    const per100 = withKcal(food ? raw : scale(raw, 100 / basis))
    if (per100.kcal == null) return setError('Enter at least calories or macros.')
    const sv = servings.filter((s) => s.label.trim() && s.grams > 0).map((s) => ({ ...s, label: s.label.trim() }))
    if (food && inMeal) {
      if (!(basis > 0)) return setError('Enter an amount.')
      const now = { name: name.trim(), brand: brand.trim() || undefined, n: per100, servings: sv }
      const was = { name: food.name, brand: food.brand, n: withKcal(food.n), servings: food.servings }
      const changed = JSON.stringify(now) !== JSON.stringify(was)
      inMeal.onDone({ ...inMeal.item, ...now, grams: Math.round(basis * 100) / 100, unit: unit.label, own: inMeal.item.own || changed || undefined })
      nav.pop()
      return
    }
    const rec: Food = {
      ...food,
      // A sheet food edited here keeps the app's version; the sheet no longer overwrites it.
      id: food?.id ?? uid(),
      name: name.trim(),
      brand: brand.trim() || undefined,
      source: food?.source ?? 'custom',
      n: per100,
      servings: sv,
      mine: true,
      lastUsed: food?.lastUsed,
      updatedAt: 0,
    }
    let msg = food ? 'Food updated' : 'Saved to My foods'
    if (food?.id.startsWith('sheet:')) {
      const renamed = rec.name !== food.name || (rec.brand ?? '') !== (food.brand ?? '')
      const valuesChanged = JSON.stringify([rec.n, rec.servings]) !== JSON.stringify([food.n, food.servings])
      if (renamed && (await renameInSheet(food, rec))) {
        // The sheet has the new name, so the food's id follows it and sync keeps matching.
        rec.id = sheetFoodId(rec.name, rec.brand)
        rec.edited = valuesChanged || undefined
        if (rec.id !== food.id) await softDelete(db.foods, food.id)
        msg = 'Renamed here and in your sheet'
      } else {
        rec.edited = true
        if (renamed) msg = 'Renamed in the app only. Add the web app URL in Settings to update the sheet too.'
      }
    }
    const saved = await save(db.foods, rec)
    const was = food?.servings.find((s) => s.guess)
    const now = was && sv[food!.servings.indexOf(was)]
    if (was && now && !now.guess) await reweighInMeals(rec.id, now.grams / was.grams)
    toast(msg)
    if (onSaved) onSaved(saved)
    else nav.pop()
  }

  async function remove() {
    if (!food) return
    // The sheet would bring a deleted food back, so one that came from there is hidden instead.
    if (food.id.startsWith('sheet:')) await save(db.foods, { ...food, hidden: true, edited: true })
    else await softDelete(db.foods, food.id)
    toast('Food deleted', { label: 'Undo', run: () => void save(db.foods, { ...food, deleted: false }) })
    nav.popAll()
  }

  const field = (k: NutrientKey) => <NutrientLine key={k} k={k} value={shown[k]} onChange={(v) => setNutrient(k, v)} />
  const amountName = isG ? `${tidy(value ?? 0)}g` : many(tidy(value ?? 0), choices[idx].name.toLowerCase())

  return (
    <>
      <PanelHeader
        title={food ? 'Edit food' : 'Create food'}
      />
      <div className="panel-body st-page food-edit" onChange={() => setError('')}>
        <div className="card st-lines">
          <label className="fe-text">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Food name" autoFocus={!food} />
          </label>
          <label className="fe-text">
            <span>Brand</span>
            <input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Optional" />
          </label>
        </div>

        <section className="fe-amount">
          <Fold open={choices.length > 1}>
            <Segmented
              options={choices.map((c, i) => ({ key: String(i), label: c.name }))}
              value={String(idx)}
              onChange={(k) => {
                const i = Number(k)
                setIdx(i)
                setValue(isFine(choices[i].unit) ? 100 : choices[i].count)
              }}
            />
          </Fold>
          <AmountField
            value={value}
            onChange={setValue}
            unit={idx}
            step={isFine(unit) ? 10 : servingStep}
            least={isFine(unit) ? 1 : 0.5}
            label={`Amount, ${choices[idx].name}`}
            note={amountNote(choices[idx], (value ?? 0) / count)}
          />
          <Fold open={!isG}>
            <div className="fe-weight">
              <input value={unit.label} onChange={(e) => patchServing({ label: e.target.value })} aria-label="Serving name" placeholder="1 pack" />
              <span>weighs</span>
              <NumberInput value={unit.guess ? undefined : unit.grams || undefined} onChange={setWeight} label="Serving weight in grams" placeholder="0" />
              <em>g</em>
            </div>
          </Fold>
        </section>

        {food && !(basis > 0) ? (
          <p className="st-note">Enter the weight to see and edit its values.</p>
        ) : (
          <>
            <section className="fe-values" aria-label={`Values in ${amountName}`}>
              <div className="card st-lines">{MAIN.map(field)}</div>
            </section>
            <div className="nu-card nu-groups">
              {NUTRIENT_GROUPS.map((g) => (
                <MoreGroup key={g.title} title={g.title} filled={g.keys.filter((k) => raw[k] != null).length} of={g.keys.length}>
                  {g.keys.map(field)}
                </MoreGroup>
              ))}
            </div>
          </>
        )}
        {food && !inMeal && (
          <button className="danger-btn" onClick={remove}>
            Delete food
          </button>
        )}
        {inMeal && <p className="st-note">Changes here stay in this meal.</p>}
        <Cta error={error}>
          <button className="primary-btn" onClick={submit} disabled={saving} aria-busy={saving}>
            {saving ? 'Saving' : inMeal ? 'Done' : food ? 'Save' : 'Save to My foods'}
          </button>
        </Cta>
      </div>
    </>
  )
}

/** Closed until asked for, so the page opens on the four numbers that matter. */
export function MoreGroup({ title, filled, of, children }: { title: string; filled: number; of: number; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <section>
      <button className="nu-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <h3>{title}</h3>
        <span>{filled ? `${filled} of ${of}` : 'Empty'}</span>
        <Icon name="chevron-down" size={18} />
      </button>
      <Fold open={open}>
        <div className="fe-more">{children}</div>
      </Fold>
    </section>
  )
}
