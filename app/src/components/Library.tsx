import { useLiveQuery } from 'dexie-react-hooks'
import { useState, type ReactNode } from 'react'
import { db, recipeTotal, uid } from '../lib/db'
import { scale } from '../lib/nutrients'
import { FoodEditor } from './FoodEditor'
import { RecipeEditor } from './RecipeEditor'
import { Empty, Icon, Segmented, useNav } from './ui'

export function Library() {
  const nav = useNav()
  const [tab, setTab] = useState<'foods' | 'meals'>('foods')
  const foods = useLiveQuery(() => db.foods.filter((f) => f.mine && !f.deleted && !f.hidden).sortBy('name'), []) ?? []
  const recipes = useLiveQuery(() => db.recipes.filter((r) => !r.deleted).sortBy('name'), []) ?? []

  return (
    <div className="screen saved">
      <div className="screen-title">
        <h1>Saved</h1>
        <button
          className="pill-btn"
          onClick={() => nav.push(tab === 'foods' ? <FoodEditor /> : <RecipeEditor recipe={{ id: uid(), name: '', items: [], servings: 1, updatedAt: 0 }} isNew />)}
        >
          <Icon name="plus" size={16} /> New {tab === 'foods' ? 'food' : 'meal'}
        </button>
      </div>
      <Segmented
        options={[
          { key: 'foods', label: `My foods (${foods.length})` },
          { key: 'meals', label: `My meals (${recipes.length})` },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'foods' &&
        (foods.length ? (
          <SavedList note="Per 100g">
            {foods.map((f) => (
              <SavedRow key={f.id} name={f.name} sub={f.brand} kcal={f.n.kcal} protein={f.n.protein} onOpen={() => nav.push(<FoodEditor food={f} />)} />
            ))}
          </SavedList>
        ) : (
          <Empty icon="leaf" title="Nothing saved yet" body="Create a food by hand, or scan a label while logging. It lands here for next time." />
        ))}
      {tab === 'meals' &&
        (recipes.length ? (
          <SavedList note="Per serving">
            {recipes.map((r) => {
              const per = scale(recipeTotal(r), 1 / (r.servings || 1))
              return (
                <SavedRow
                  key={r.id}
                  name={r.name}
                  sub={`${r.items.length} ingredient${r.items.length === 1 ? '' : 's'}`}
                  kcal={per.kcal}
                  protein={per.protein}
                  onOpen={() => nav.push(<RecipeEditor recipe={r} />)}
                />
              )
            })}
          </SavedList>
        ) : (
          <Empty icon="bowl" title="No meals yet" body="Build your usual poha or dal-chawal from ingredients once, then log it in one tap." />
        ))}
    </div>
  )
}

/** The unit is said once above the list, so the rows don't repeat it. */
function SavedList({ note, children }: { note: string; children: ReactNode }) {
  return (
    <section className="sv-group">
      <p className="sv-note">{note}</p>
      <div className="card list">{children}</div>
    </section>
  )
}

/** What it is on the left, what's in it on the right. */
function SavedRow({ name, sub, kcal, protein, onOpen }: { name: string; sub?: string; kcal?: number; protein?: number; onOpen: () => void }) {
  return (
    <button className="row" onClick={onOpen}>
      <span className="row-main">
        <span className="row-title">{name}</span>
        {sub && <span className="row-sub">{sub}</span>}
      </span>
      <span className="sv-side">
        <span className="sv-kcal">{Math.round(kcal ?? 0)} cal</span>
        <span className="row-sub">{Math.round(protein ?? 0)}g protein</span>
      </span>
    </button>
  )
}
