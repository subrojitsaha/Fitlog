import { useEffect, useRef, useState, type ReactNode } from 'react'
import { getSetting, recipeTotal, type Food, type Recipe } from '../lib/db'
import { useFoods } from '../lib/live'
import { scale, type Nutrients } from '../lib/nutrients'
import { matchScore, searchIfct, searchOFF, searchUSDA } from '../lib/search'
import { onePortion, usualPortion } from './FoodDetail'
import { FoodFacts } from './FoodFacts'
import { FoodForm, type AddNewFood } from './FoodForm'
import { ScanFood } from './ScanFood'
import { Num, Swap } from './motion'
import { choice, many, tidy, type Unit } from './units'
import { Icon, Segmented, useNav } from './ui'

type Tab = 'recent' | 'foods' | 'meals'

/** Names a portion only when it isn't simply one serving. */
function portionNote(food: Food, amount: number, unit: Unit) {
  if (unit.label === 'g') return `${tidy(amount)}g`
  if (unit === food.servings[0] && amount === 1) return ''
  const c = choice(unit)
  return many(tidy(amount * c.count), c.name.toLowerCase())
}

function best<T extends { name: string; category?: string }>(list: T[], term: string): T[] {
  if (!term) return list
  return list
    .map((x) => ({ x, s: Math.max(matchScore(x.name, term), x.category ? matchScore(x.category, term) * 0.9 : 0) }))
    .filter((y) => y.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((y) => y.x)
}

/**
 * Finding food, the same wherever food is added: a search bar, tabs for what you already have, one list.
 * + adds the portion the row shows. A tap on the row opens it to choose the amount.
 */
export function FoodBrowser({ onAdd, onOpen, onNew, to, meals }: { onAdd: (f: Food, amount: number, unit: Unit) => void; onOpen: (f: Food) => void; onNew: AddNewFood; to: string; meals?: { list: Recipe[]; onAdd: (r: Recipe) => void; onOpen: (r: Recipe) => void } }) {
  const nav = useNav()
  const foods = useFoods()
  const [q, setQ] = useState('')
  const term = q.trim()
  const [ifct, setIfct] = useState<Food[]>([])
  const [online, setOnline] = useState<{ off: Food[]; usda: Food[]; failed: boolean } | null>(null)
  const [loading, setLoading] = useState(false)
  const [flash, setFlash] = useState('')
  const latest = useRef('')
  latest.current = term

  // Adding a food makes it the most recent. The order is kept while the page is open, so rows don't jump under the finger.
  const order = useRef<Map<string, number> | null>(null)
  if (!order.current && foods.length) order.current = new Map(foods.map((f) => [f.id, f.lastUsed ?? 0]))
  const usedAt = (f: Food) => order.current?.get(f.id) || f.lastUsed || 0
  const recent = foods.filter((f) => f.lastUsed).sort((a, b) => usedAt(b) - usedAt(a))
  const mine = foods.filter((f) => f.mine).sort((a, b) => a.name.localeCompare(b.name))
  const [picked, setPicked] = useState<Tab | null>(null)
  const tab = picked ?? (recent.length ? 'recent' : 'foods')

  useEffect(() => {
    setOnline(null)
    setLoading(false)
    if (term.length < 2) return setIfct([])
    let live = true
    void searchIfct(term, 20).then((r) => live && setIfct(r))
    return () => {
      live = false
    }
  }, [term])

  async function searchOnline() {
    if (term.length < 2 || loading) return
    setLoading(true)
    const [off, usda] = await Promise.allSettled([searchOFF(term), searchUSDA(term, await getSetting<string>('usdaKey', ''))])
    if (latest.current !== term) return
    setOnline({
      off: off.status === 'fulfilled' ? off.value : [],
      usda: usda.status === 'fulfilled' ? usda.value : [],
      failed: off.status === 'rejected' || usda.status === 'rejected',
    })
    setLoading(false)
  }

  const added = (id: string) => {
    setFlash(id)
    setTimeout(() => setFlash((x) => (x === id ? '' : x)), 900)
  }
  const line = (id: string, name: string, sub: string, n: Nutrients, open: () => void, add: () => void) => (
    <div key={id} className="fl-pick">
      <button className="row" onClick={open}>
        <FoodFacts name={name} sub={sub} n={n} />
      </button>
      <button
        className="fl-plus"
        aria-label={`Add ${name}`}
        onClick={() => {
          add()
          added(id)
        }}
      >
        <span key={flash === id ? 'done' : 'add'} className="turn">
          <Icon name={flash === id ? 'check' : 'plus'} size={20} />
        </span>
      </button>
    </div>
  )
  const foodLine = (portion: (f: Food) => { amount: number; unit: Unit }) => (f: Food) => {
    const { amount, unit } = portion(f)
    const sub = [f.brand, portionNote(f, amount, unit)].filter(Boolean).join(', ')
    return line(f.id, f.name, sub, scale(f.n, (amount * unit.grams) / 100), () => onOpen(f), () => onAdd(f, amount, unit))
  }
  const mealLine = (r: Recipe) =>
    line(r.id, r.name, `${r.items.length} food${r.items.length === 1 ? '' : 's'}`, recipeTotal(r), () => meals!.onOpen(r), () => meals!.onAdd(r))

  let body: ReactNode
  if (term) {
    const myHits = best(mine, term)
    const recentHits = best(recent.filter((f) => !f.mine), term).slice(0, 8)
    const known = new Set([...myHits, ...recentHits].map((f) => f.id))
    const group = (title: string, rows: ReactNode[]) =>
      rows.length > 0 && (
        <section key={title}>
          <h2 className="label">{title}</h2>
          <div className="card fl">{rows}</div>
        </section>
      )
    const none = online && !online.off.length && !online.usda.length
    body = (
      <>
        {group('My foods', myHits.map(foodLine(onePortion)))}
        {meals && group('My meals', best(meals.list, term).map(mealLine))}
        {group('Recent', recentHits.map(foodLine(usualPortion)))}
        {group('Indian ingredients', ifct.filter((f) => !known.has(f.id)).map(foodLine(onePortion)))}
        {group('Packaged foods', (online?.off ?? []).filter((f) => !known.has(f.id)).map(foodLine(onePortion)))}
        {group('USDA', (online?.usda ?? []).filter((f) => !known.has(f.id)).map(foodLine(onePortion)))}
        {none && (
          <p className="st-note" role="status">
            {online.failed ? 'The online search did not work. Try again in a moment.' : 'Nothing found online.'}
          </p>
        )}
        {term.length >= 2 && (!online || online.failed) && (
          <div className="card fl">
            <button className="row fl-add" disabled={loading} onClick={searchOnline}>
              <Icon name="search" size={20} />
              <span className="fl-quick">{loading ? 'Searching online' : 'Search online'}</span>
              <small>Packaged foods</small>
            </button>
          </div>
        )}
      </>
    )
  } else {
    const rows = tab === 'recent' ? recent.slice(0, 25).map(foodLine(usualPortion)) : tab === 'foods' ? mine.map(foodLine(onePortion)) : (meals?.list ?? []).map(mealLine)
    const empty = { recent: 'What you log shows up here.', foods: 'Foods you save show up here.', meals: 'Meals you build in Saved show up here.' }[tab]
    body = (
      <>
        <Segmented<Tab>
          options={[{ key: 'recent', label: 'Recent' }, { key: 'foods', label: 'My foods' }, ...(meals ? [{ key: 'meals' as const, label: 'My meals' }] : [])]}
          value={tab}
          onChange={setPicked}
        />
        <Swap id={tab} order={['recent', 'foods', 'meals'].indexOf(tab)} className="wide">
          <div className="card fl">
            {rows}
            {!rows.length && <p className="fl-empty">{empty}</p>}
          </div>
        </Swap>
      </>
    )
  }

  return (
    <>
      <form
        className="search"
        onSubmit={(e) => {
          e.preventDefault()
          void searchOnline()
        }}
      >
        <Icon name="search" size={18} />
        <input placeholder="Search any food" aria-label="Search any food" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
        {q && (
          <button type="button" className="icon-btn search-close" aria-label="Clear search" onClick={() => setQ('')}>
            <Icon name="close" size={18} />
          </button>
        )}
      </form>
      {body}
      {/* What was searched for becomes the name, so a food nobody lists is still two taps away. */}
      <div className="add-dock">
        <label>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              e.target.value = ''
              if (files.length) nav.push(<ScanFood files={files} to={to} name={term} onAdd={onNew} />)
            }}
          />
          <Icon name="camera" size={22} /> Scan
        </label>
        <button onClick={() => nav.push(<FoodForm to={to} name={term} onAdd={onNew} />)}>
          <Icon name="plus" size={22} /> Add
        </button>
      </div>
    </>
  )
}

/** What has been added so far, with the way out. */
export function Tray({ kcal, names, onDone }: { kcal?: number; names: string[]; onDone: () => void }) {
  if (!names.length) return null
  return (
    <div className="tray">
      <div className="tray-info">
        <b>
          {names.length} added{kcal != null && <>, <Num value={kcal} /> cal</>}
        </b>
        <span>{names.join(', ')}</span>
      </div>
      <button className="tray-done" onClick={onDone}>
        Done
      </button>
    </div>
  )
}
