import { useState } from 'react'
import { db, recipeTotal, save, uid, type Recipe, type RecipeItem } from '../lib/db'
import { scale } from '../lib/nutrients'
import { FoodEditor } from './FoodEditor'
import { FoodFacts } from './FoodFacts'
import { FoodPicker } from './FoodPicker'
import { Fold, watchList } from './motion'
import { DaySum } from './Today'
import { Icon, PanelHeader, SwipeRow, toast, useNav } from './ui'

/** Each row keeps its own key, also when its food is edited, so only a row that really comes or goes moves. */
const keys = new WeakMap<RecipeItem, string>()
function rowKey(it: RecipeItem) {
  if (!keys.has(it)) keys.set(it, uid())
  return keys.get(it)!
}
function sameRow(was: RecipeItem, now: RecipeItem) {
  keys.set(now, rowKey(was))
  return now
}

/** A meal is a name and the foods in one serving of it. Its foods are copies: changing one here leaves My foods alone. */
export function RecipeEditor({ recipe, isNew }: { recipe: Recipe; isNew?: boolean }) {
  const nav = useNav()
  const [name, setName] = useState(recipe.name)
  const [items, setItems] = useState<RecipeItem[]>(recipe.items)
  const [error, setError] = useState('')

  async function submit() {
    if (!name.trim()) return setError('Give the meal a name.')
    if (!items.length) return setError('Add at least one food.')
    await save(db.recipes, { ...recipe, name: name.trim(), servings: 1, cookedGrams: undefined, items })
    toast(isNew ? 'Saved to My meals' : 'Meal updated')
    nav.pop()
  }

  async function remove() {
    await save(db.recipes, { ...recipe, deleted: true, removed: true })
    toast('Meal deleted', { label: 'Undo', run: () => void save(db.recipes, { ...recipe, deleted: false, removed: undefined }) })
    nav.popAll()
  }

  function removeItem(i: number) {
    const it = items[i]
    setItems((s) => s.filter((x) => x !== it))
    toast(`Removed ${it.name}`, { label: 'Undo', run: () => setItems((s) => [...s.slice(0, i), it, ...s.slice(i)]) })
  }

  const edit = (it: RecipeItem) =>
    nav.push(
      <FoodEditor
        food={{ id: it.foodId ?? '', name: it.name, brand: it.brand, source: 'custom', n: it.n, servings: it.servings ?? [], mine: false, updatedAt: 0 }}
        inMeal={{ item: it, onDone: (next) => setItems((s) => s.map((x) => (x === it ? sameRow(it, next) : x))) }}
      />,
    )

  return (
    <>
      <PanelHeader title={isNew ? 'Create meal' : 'Edit meal'} />
      <div className="panel-body st-page meal-edit">
        <div className="card st-lines">
          <label className="fe-text">
            <span>Name</span>
            <input
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                setError('')
              }}
              placeholder="Meal name"
              autoFocus={isNew}
            />
          </label>
        </div>
        <section className="fl-group">
          <h2 className="label">Per serving</h2>
          <DaySum t={recipeTotal({ items })} label="Per serving" />
        </section>
        <section className="fl-group">
          <h2 className="label">Food</h2>
          <div className="card fl" ref={watchList}>
            {items.map((it, i) => (
              <SwipeRow key={rowKey(it)} onClick={() => edit(it)} onDelete={() => removeItem(i)}>
                <FoodFacts name={it.name} sub={it.brand} n={scale(it.n, it.grams / 100)} />
              </SwipeRow>
            ))}
            <button
              className="row fl-add"
              onClick={() => {
                setError('')
                nav.push(<FoodPicker onAdd={(it) => setItems((s) => [...s, it])} />)
              }}
            >
              <Icon name="plus" size={20} /> Add food
            </button>
          </div>
        </section>
        <Fold open={!!error} gap={28}>
          <p className="st-note bad" role="alert">
            {error}
          </p>
        </Fold>
        <div className="fe-end">
          <button className="primary-btn" onClick={submit}>
            Save
          </button>
          {!isNew && (
            <button className="danger-btn" onClick={remove}>
              Delete meal
            </button>
          )}
        </div>
      </div>
    </>
  )
}
