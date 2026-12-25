import { useRef, useState, type ReactNode } from 'react'
import { db, save, uid, type Food, type Serving } from '../lib/db'
import { NUTRIENT_GROUPS, scale, withKcal, type NutrientKey, type Nutrients } from '../lib/nutrients'
import type { LabelFood } from '../lib/ocr/label'
import { matchScore } from '../lib/search'
import { useFoods } from '../lib/live'
import { logNew } from './AddFood'
import { FoodFacts } from './FoodFacts'
import { mealName } from './MealPick'
import { Cta } from './Cta'
import { MealSheet } from './MealSheet'
import { AmountField } from './AmountField'
import { MAIN, MoreGroup, NutrientLine } from './FoodEditor'
import { Fold } from './motion'
import { choice, GRAMS, isFine, servingStep, tidy, type Unit } from './units'
import { Icon, NumberInput, PanelHeader, Segmented, toast, useNav } from './ui'

export interface NewFood {
  food: Food
  amount: number
  unit: Unit
  /** False when nobody said what a serving weighs: the food's grams are then only a stand-in. */
  weighed: boolean
}
/** Nobody chose a meal yet, so the end of the form asks where the food goes. `first` is the main button. */
export interface Ask {
  date: string
  first: 'diary' | 'foods'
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
 * With `to` the meal is known. With `ask` the two buttons at the end decide.
 */
export function FoodForm({ to, name: typed = '', scan, top, ask, onAdd }: { to?: string; name?: string; scan?: Scanned; top?: ReactNode; ask?: Ask; onAdd?: AddNewFood }) {
  const nav = useNav()
  const [name, setName] = useState(scan?.name || typed)
  const [brand, setBrand] = useState(scan?.brand ?? '')
  const [serving, setServing] = useState<Serving>(scan?.serving ?? { label: ask?.first === 'foods' ? '1 pack' : '1 serving', grams: 0 })
  // Saving needs a weight, logging doesn't, so it is only asked for when it matters.
  const [weigh, setWeigh] = useState(ask?.first === 'foods')
  const choices = [serving, GRAMS].map(choice)
  const start = scan ? firstAmount(scan) : { idx: 0, value: 1 }
  const [idx, setIdx] = useState(start.idx)
  const [value, setValue] = useState<number | undefined>(start.value)
  const { unit, count } = choices[idx]
  const patch = (change: Partial<Serving>) => {
    setServing({ ...serving, ...change })
    setSame(false)
  }
  const isG = idx === 1
  // The numbers belong to an amount. Change the amount and they follow.
  const [facts, setFacts] = useState<{ n: Nutrients; idx: number; value: number }>(
    scan ? (scan.per === '100g' ? { n: scan.n, idx: 1, value: 100 } : { n: scan.n, idx: 0, value: count }) : { n: {}, idx: 0, value: 1 },
  )
  const [keep, setKeep] = useState(false)
  const [error, setError] = useState('')
  const busy = useRef(false)

  const last = useRef(value || 1)
  if (value) last.current = value
  const now = value || last.current
  const grams = (i: number, v: number) => (v / choices[i].count) * choices[i].unit.grams
  const factor = facts.idx === idx ? now / facts.value : serving.grams > 0 ? grams(idx, now) / grams(facts.idx, facts.value) : 1
  const shown = scale(facts.n, factor)
  const setNutrient = (k: NutrientKey, v: number | undefined) => {
    setSame(false)
    const next = { ...shown }
    if (v == null) delete next[k]
    else next[k] = v
    setFacts({ n: next, idx, value: now })
  }

  // Something you already have is quicker to pick than to type again.
  const foods = useFoods()
  const [from, setFrom] = useState<Food | null>(null)
  /** False once the picked food's own details were changed: then it is a new food. */
  const [same, setSame] = useState(true)
  const term = name.trim()
  const known = ask?.first === 'diary' && !scan && !from && term.length > 1 ? foods.map((f) => ({ f, s: matchScore(f.name, term) })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s).slice(0, 3).map((x) => x.f) : []
  function use(f: Food) {
    const sv = f.servings[0]
    setFrom(f)
    setSame(true)
    setName(f.name)
    setBrand(f.brand ?? '')
    setServing(sv ?? { label: '1 serving', grams: 0 })
    setFacts({ n: f.n, idx: 1, value: 100 })
    setIdx(sv ? 0 : 1)
    setValue(sv ? choice(sv).count : 100)
  }

  async function add(go?: 'diary' | 'foods', keep_ = keep) {
    const keep = go === 'foods' || keep_
    if (busy.current) return
    if (!value) return setError(to ? 'Enter how much you had.' : 'Enter the amount.')
    const all = withKcal(shown)
    if (all.kcal == null) return setError('Enter the calories, or the macros.')
    const weighed = isG || serving.grams > 0
    if (keep && !name.trim()) return setError('Give it a name to save it.')
    if (keep && !weighed) {
      setWeigh(true)
      return setError(`Enter what ${serving.label || '1 serving'} weighs to save it.`)
    }
    if (go === 'diary')
      return nav.push(
        <MealSheet
          date={ask!.date}
          about={<>{name.trim() || 'Food'}, {Math.round(all.kcal)} cal</>}
          canKeep={!(from?.mine && same) && !!name.trim() && weighed}
          onPick={(meal, keep) => void finish(keep, async (f) => {
            await logNew(f, ask!.date, meal)
            toast(`Added to ${mealName(meal).toLowerCase()}`)
          })}
        />,
        { sheet: true },
      )
    await finish(keep, go ? () => toast('Saved to My foods') : onAdd!)
  }

  async function finish(keep: boolean, done: (f: NewFood) => unknown) {
    if (busy.current || !value) return
    busy.current = true
    const all = withKcal(shown)
    const weighed = isG || serving.grams > 0
    const sv = { label: serving.label.trim() || '1 serving', grams: serving.grams > 0 ? serving.grams : STAND_IN }
    const used: Unit = isG ? GRAMS : sv
    const total = (value / count) * used.grams
    const food: Food = from && same ? { ...from, mine: keep || from.mine } : {
      id: uid(),
      name: name.trim() || 'Food',
      brand: brand.trim() || undefined,
      source: scan ? 'label' : 'custom',
      n: scale(all, 100 / total),
      servings: serving.grams > 0 || !weighed ? [sv] : [],
      mine: keep,
      updatedAt: 0,
    }
    done({ food: keep ? await save(db.foods, food) : food, amount: tidy(value / count), unit: used, weighed })
    nav[ask ? 'popAll' : 'pop']()
  }

  return (
    <>
      <PanelHeader title="Add food" />
      <div className="panel-body st-page food-edit" onChange={() => setError('')}>
        {top}
        <div className="card st-lines">
          <label className="fe-text">
            <span>Name</span>
            <input value={name} onChange={(e) => {
                setName(e.target.value)
                setFrom(null)
              }} placeholder="Food name" />
          </label>
          <Fold open={known.length > 0}>
            <div className="fe-known">
              {known.map((f) => (
                <button key={f.id} className="row" onClick={() => use(f)}>
                  <FoodFacts name={f.name} sub={f.brand} n={scale(f.n, (f.servings[0]?.grams ?? 100) / 100)} />
                </button>
              ))}
            </div>
          </Fold>
          <label className="fe-text">
            <span>Brand</span>
            <input value={brand} onChange={(e) => {
                setBrand(e.target.value)
                setSame(false)
              }} placeholder="Optional" />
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
          <Fold open={!isG && (keep || weigh || serving.grams > 0)}>
            <div className="fe-weight">
              <input value={serving.label} onChange={(e) => patch({ label: e.target.value })} aria-label="Serving name" placeholder="1 serving" />
              <span>weighs</span>
              <NumberInput value={serving.grams || undefined} onChange={(v) => patch({ grams: v ?? 0 })} label="Serving weight in grams" placeholder="0" />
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

        {to && (
          <label className="card fe-keep">
            <span>Save to My foods</span>
            <input type="checkbox" role="switch" checked={keep} onChange={(e) => setKeep(e.target.checked)} />
            <i aria-hidden />
          </label>
        )}
        <Cta error={error}>
          {ask ? (
            (ask.first === 'diary' ? (['foods', 'diary'] as const) : (['diary', 'foods'] as const)).map((go) => {
              // Something already in My foods, left as it was, has nothing to save.
              if (go === 'foods' && from?.mine && same) return null
              return (
                <button key={go} className={go === ask.first ? 'primary-btn' : 'second-btn'} aria-label={go === 'diary' ? 'Add to diary' : 'Save to My foods'} onClick={() => add(go)}>
                  <Icon name={go === 'diary' ? 'plus' : 'bookmark'} size={20} />
                  {go === ask.first ? (go === 'diary' ? 'Add to diary' : 'Save to My foods') : go === 'diary' ? 'Diary' : 'Save'}
                </button>
              )
            })
          ) : (
            <button className="primary-btn" onClick={() => add()}>
              <Icon name="plus" size={20} />
              Add to {to}
            </button>
          )}
        </Cta>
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
