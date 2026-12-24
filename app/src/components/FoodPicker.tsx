import { useEffect, useRef, useState } from 'react'
import { getSetting, type Food, type RecipeItem } from '../lib/db'
import { useFoods } from '../lib/live'
import { scale } from '../lib/nutrients'
import { matchScore, searchIfct, searchOFF, searchUSDA } from '../lib/search'
import { FoodEditor } from './FoodEditor'
import { FoodFacts } from './FoodFacts'
import { Icon, PanelHeader, useNav } from './ui'

/** One serving of a food, or 100g when it has none. */
function asItem(f: Food): RecipeItem {
  const s = f.servings[0]
  return { foodId: f.id, name: f.name, brand: f.brand, grams: s?.grams ?? 100, unit: s?.label ?? 'g', n: f.n, servings: f.servings }
}

/** Add foods to a meal: + takes one serving, a tap on the food opens it to set the amount first. */
export function FoodPicker({ onAdd }: { onAdd: (it: RecipeItem) => void }) {
  const nav = useNav()
  const [q, setQ] = useState('')
  const [ifct, setIfct] = useState<Food[]>([])
  const [online, setOnline] = useState<{ off: Food[]; usda: Food[]; failed: boolean } | null>(null)
  const [loading, setLoading] = useState(false)
  const [added, setAdded] = useState<string[]>([])
  const [flash, setFlash] = useState('')
  const latest = useRef('')
  const term = q.trim()
  latest.current = term
  const foods = useFoods()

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

  function add(it: RecipeItem, id: string) {
    onAdd(it)
    setAdded((a) => [...a, it.name])
    setFlash(id)
    setTimeout(() => setFlash((x) => (x === id ? '' : x)), 900)
  }

  const match = (list: Food[]) =>
    term
      ? list
          .map((f) => ({ f, s: matchScore(f.name, term) }))
          .filter((x) => x.s > 0)
          .sort((a, b) => b.s - a.s)
          .map((x) => x.f)
      : list
  const mine = match(foods.filter((f) => f.mine).sort((a, b) => a.name.localeCompare(b.name)))
  const recent = match(foods.filter((f) => !f.mine && f.lastUsed).sort((a, b) => (b.lastUsed ?? 0) - (a.lastUsed ?? 0))).slice(0, 15)
  const known = new Set([...mine, ...recent].map((f) => f.id))
  const groups: [string, Food[]][] = [
    ['My foods', mine],
    ['Recent', recent],
    ['Indian ingredients', ifct.filter((f) => !known.has(f.id))],
    ['Packaged foods', online?.off ?? []],
    ['USDA', online?.usda ?? []],
  ]
  const none = groups.every(([, list]) => !list.length)

  return (
    <>
      <PanelHeader title="Add food" />
      <div className="panel-body st-page has-tray">
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault()
            void searchOnline()
          }}
        >
          <Icon name="search" size={20} />
          <input placeholder="Search any food" aria-label="Search any food" value={q} onChange={(e) => setQ(e.target.value)} enterKeyHint="search" />
          {q && (
            <button type="button" className="icon-btn search-close" aria-label="Clear search" onClick={() => setQ('')}>
              <Icon name="close" size={18} />
            </button>
          )}
        </form>
        {groups.map(
          ([title, list]) =>
            list.length > 0 && (
              <section key={title} className="fl-group">
                <h2 className="label">{title}</h2>
                <div className="card fl">
                  {list.map((f) => {
                    const it = asItem(f)
                    return (
                      <div key={f.id} className="fl-pick">
                        <button
                          className="row"
                          onClick={() => nav.push(<FoodEditor food={f} inMeal={{ item: it, isNew: true, onDone: (x) => add(x, f.id) }} />)}
                        >
                          <FoodFacts name={f.name} sub={[f.brand, !f.servings.length && '100g'].filter(Boolean).join(', ')} n={scale(f.n, it.grams / 100)} />
                        </button>
                        <button className="fl-plus" aria-label={`Add ${f.name}`} onClick={() => add(it, f.id)}>
                          <Icon name={flash === f.id ? 'check' : 'plus'} size={20} />
                        </button>
                      </div>
                    )
                  })}
                </div>
              </section>
            ),
        )}
        {none && <p className="st-note">{term ? 'Nothing found on this phone.' : 'Search for a food to add it.'}</p>}
        {online && !online.off.length && !online.usda.length && (
          <p className="st-note" role="status">
            {online.failed ? 'The online search did not work. Try again in a moment.' : 'Nothing found online.'}
          </p>
        )}
        {term.length >= 2 && (!online || online.failed) && (
          <button className="st-quiet" disabled={loading} onClick={searchOnline}>
            {loading ? 'Searching' : 'Search online too'}
          </button>
        )}
      </div>
      {added.length > 0 && (
        <div className="tray">
          <div className="tray-info">
            <b>{added.length} added</b>
            <span>{added.join(', ')}</span>
          </div>
          <button className="tray-done" onClick={nav.pop}>
            Done
          </button>
        </div>
      )}
    </>
  )
}
