import { useRef, useState, type ReactNode } from 'react'
import { db, save, uid, type Food, type Serving } from '../lib/db'
import { NUTRIENT_GROUPS, scale, withKcal, type NutrientKey, type Nutrients } from '../lib/nutrients'
import type { LabelFood } from '../lib/ocr/label'
import { AmountField } from './AmountField'
import { MAIN, MoreGroup, NutrientLine } from './FoodEditor'
import { Fold } from './motion'
import { choice, GRAMS, isFine, servingStep, tidy, type Unit } from './units'
import { NumberInput, PanelHeader, Segmented, toast, useNav } from './ui'

export interface NewFood {
  food: Food
  amount: number
  unit: Unit
  /** False when nobody said what a serving weighs: the food's grams are then only a stand-in. */
  weighed: boolean
}
export type AddNewFood = (f: NewFood) => void

export interface Scanned extends LabelFood {
  /** What the note says was eaten. */
  eaten: { grams?: number; servings?: number }
}

/** A serving of unknown weight is stored as if it weighed this. */
const STAND_IN = 100

/**
 * A food that isn't in any list: typed in, or read from a label. Only the calories are needed.
 * Without `to` it goes to My foods and nowhere else. `pick` is the row that chooses the meal.
 */
export function FoodForm({ to, name: typed = '', scan, top, pick, onAdd }: { to?: string; name?: string; scan?: Scanned; top?: ReactNode; pick?: ReactNode; onAdd?: AddNewFood }) {
  const nav = useNav()
  const [name, setName] = useState(scan?.name || typed)
  const [brand, setBrand] = useState(scan?.brand ?? '')
  const [serving, setServing] = useState<Serving>(scan?.serving ?? { label: '1 serving', grams: 0 })
  const choices = [serving, GRAMS].map(choice)
  const start = scan ? firstAmount(scan) : { idx: 0, value: 1 }
  const [idx, setIdx] = useState(start.idx)
  const [value, setValue] = useState<number | undefined>(start.value)
  const { unit, count } = choices[idx]
  const isG = idx === 1
  // The numbers belong to an amount. Change the amount and they follow.
  const [facts, setFacts] = useState<{ n: Nutrients; idx: number; value: number }>(
    scan ? (scan.per === '100g' ? { n: scan.n, idx: 1, value: 100 } : { n: scan.n, idx: 0, value: count }) : { n: {}, idx: 0, value: 1 },
  )
  const [keep, setKeep] = useState(!to)
  const [error, setError] = useState('')
  const busy = useRef(false)

  const last = useRef(value || 1)
  if (value) last.current = value
  const now = value || last.current
  const grams = (i: number, v: number) => (v / choices[i].count) * choices[i].unit.grams
  const factor = facts.idx === idx ? now / facts.value : serving.grams > 0 ? grams(idx, now) / grams(facts.idx, facts.value) : 1
  const shown = scale(facts.n, factor)
  const setNutrient = (k: NutrientKey, v: number | undefined) => {
    const next = { ...shown }
    if (v == null) delete next[k]
    else next[k] = v
    setFacts({ n: next, idx, value: now })
  }

  async function add() {
    if (busy.current) return
    if (!value) return setError(to ? 'Enter how much you had.' : 'Enter the amount.')
    const all = withKcal(shown)
    if (all.kcal == null) return setError('Enter the calories, or the macros.')
    const weighed = isG || serving.grams > 0
    if (keep && !name.trim()) return setError('Give it a name to save it.')
    if (keep && !weighed) return setError(`Enter what ${serving.label || '1 serving'} weighs to save it.`)
    busy.current = true
    const sv = { label: serving.label.trim() || '1 serving', grams: serving.grams > 0 ? serving.grams : STAND_IN }
    const used: Unit = isG ? GRAMS : sv
    const total = (value / count) * used.grams
    const food: Food = {
      id: uid(),
      name: name.trim() || 'Food',
      brand: brand.trim() || undefined,
      source: scan ? 'label' : 'custom',
      n: scale(all, 100 / total),
      servings: serving.grams > 0 || !weighed ? [sv] : [],
      mine: keep,
      updatedAt: 0,
    }
    const kept = keep ? await save(db.foods, food) : food
    if (!to) toast('Saved to My foods')
    onAdd?.({ food: kept, amount: tidy(value / count), unit: used, weighed })
    nav.pop()
  }

  return (
    <>
      <PanelHeader title={to ? 'Add food' : 'Create food'} />
      <div className="panel-body st-page food-edit" onChange={() => setError('')}>
        {top}
        <div className="card st-lines">
          <label className="fe-text">
            <span>Name</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Food name" />
          </label>
          <label className="fe-text">
            <span>Brand</span>
            <input value={brand} onChange={(e) => setBrand(e.target.value)} placeholder="Optional" />
          </label>
        </div>

        <section className="fe-amount">
          <Segmented
            options={choices.map((c, i) => ({ key: String(i), label: c.name }))}
            value={String(idx)}
            onChange={(k) => {
              const i = Number(k)
              if (i === idx) return
              setIdx(i)
              setValue(i === 1 ? (serving.grams > 0 ? tidy(grams(0, now)) : 100) : serving.grams > 0 ? tidy((now / serving.grams) * choices[0].count) : choices[0].count)
            }}
          />
          <AmountField
            value={value}
            onChange={(v) => {
              setValue(v)
              setError('')
            }}
            unit={idx}
            step={isFine(unit) ? 10 : servingStep}
            least={isFine(unit) ? 1 : 0.5}
            label={`Amount, ${choices[idx].name}`}
            note={isG ? 'grams' : serving.grams > 0 ? `${tidy(grams(0, value ?? 0))}g in total` : choices[idx].name.toLowerCase()}
          />
          <Fold open={!isG && (keep || serving.grams > 0)}>
            <div className="fe-weight">
              <input value={serving.label} onChange={(e) => setServing({ ...serving, label: e.target.value })} aria-label="Serving name" placeholder="1 serving" />
              <span>weighs</span>
              <NumberInput value={serving.grams || undefined} onChange={(v) => setServing({ ...serving, grams: v ?? 0 })} label="Serving weight in grams" placeholder="0" />
              <em>g</em>
            </div>
          </Fold>
        </section>

        <div className="card st-lines fe-values">
          {MAIN.map((k) => (
            <NutrientLine key={k} k={k} value={shown[k]} onChange={(v) => setNutrient(k, v)} />
          ))}
        </div>
        <div className="nu-card nu-groups">
          {NUTRIENT_GROUPS.map((g) => (
            <MoreGroup key={g.title} title={g.title} filled={g.keys.filter((k) => facts.n[k] != null).length} of={g.keys.length}>
              {g.keys.map((k) => (
                <NutrientLine key={k} k={k} value={shown[k]} onChange={(v) => setNutrient(k, v)} />
              ))}
            </MoreGroup>
          ))}
        </div>

        {pick}
        {to && (
          <label className="card fe-keep">
            <span>Save to My foods</span>
            <input type="checkbox" role="switch" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
            <i aria-hidden />
          </label>
        )}
        <Fold open={!!error} gap={20}>
          <p className="st-note bad" role="alert">
            {error}
          </p>
        </Fold>
        <div className="fe-end">
          <button className="primary-btn" onClick={add}>
            {to ? `Add to ${to}` : 'Save to My foods'}
          </button>
        </div>
      </div>
    </>
  )
}

/** What the note says, else one serving, else 100g. */
function firstAmount({ eaten, serving, per }: Scanned): { idx: number; value: number } {
  const count = serving ? choice(serving).count : 1
  if (per === 'serving') return { idx: 0, value: eaten.servings ?? 1 }
  if (eaten.grams) {
    const n = serving ? eaten.grams / serving.grams : 0
    return n && Number.isInteger(tidy(n * 2)) && Math.abs(n * 2 - Math.round(n * 2)) < 0.01 ? { idx: 0, value: tidy(n * count) } : { idx: 1, value: tidy(eaten.grams) }
  }
  return serving ? { idx: 0, value: count } : { idx: 1, value: 100 }
}
