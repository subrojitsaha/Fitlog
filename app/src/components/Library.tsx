import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { db, recipeTotal, uid } from '../lib/db'
import { fmt, scale } from '../lib/nutrients'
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
          <div className="card list">
            {foods.map((f) => (
              <button key={f.id} className="row" onClick={() => nav.push(<FoodEditor food={f} />)}>
                <div className="row-main">
                  <div className="row-title">{f.name}</div>
                  <div className="row-sub">
                    {f.brand && <>{f.brand}<i className="sep">|</i></>}
                    <b className="p-tag">{fmt(f.n.protein ?? 0)}g P</b>
                    <span className="per">/100g</span>
                  </div>
                </div>
                <span className="sv-kcal">
                  {Math.round(f.n.kcal ?? 0)} <small>cal</small>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <Empty icon="leaf" title="Nothing saved yet" body="Create a food by hand, or scan a label while logging. It lands here for next time." />
        ))}
      {tab === 'meals' &&
        (recipes.length ? (
          <div className="card list">
            {recipes.map((r) => {
              const per = scale(recipeTotal(r), 1 / (r.servings || 1))
              return (
                <button key={r.id} className="row" onClick={() => nav.push(<RecipeEditor recipe={r} />)}>
                  <div className="row-main">
                    <div className="row-title">{r.name}</div>
                    <div className="row-sub">
                      {r.items.length} ingredient{r.items.length === 1 ? '' : 's'}
                      {r.servings > 1 && <><i className="sep">|</i>1 of {r.servings} servings</>}
                    </div>
                  </div>
                  <span className="sv-kcal">
                    {Math.round(per.kcal ?? 0)} <small>cal</small>
                  </span>
                </button>
              )
            })}
          </div>
        ) : (
          <Empty icon="bowl" title="No meals yet" body="Build your usual poha or dal-chawal from ingredients once, then log it in one tap." />
        ))}
    </div>
  )
}
