import { useState, type ReactNode } from 'react'
import { recipeTotal, uid } from '../lib/db'
import { useFoods, useRecipes } from '../lib/live'
import { scale, type Nutrients } from '../lib/nutrients'
import { FoodEditor } from './FoodEditor'
import { FoodFacts } from './FoodFacts'
import { RecipeEditor } from './RecipeEditor'
import { Swap } from './motion'
import { Empty, Icon, Segmented, useNav } from './ui'

export function Library() {
  const nav = useNav()
  const [tab, setTab] = useState<'foods' | 'meals'>('foods')
  const foods = useFoods().filter((f) => f.mine).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))
  const recipes = useRecipes()

  return (
    <div className="screen saved">
      <div className="screen-title">
        <h1>Saved</h1>
        <button
          className="pill-btn"
          onClick={() => nav.push(tab === 'foods' ? <FoodEditor /> : <RecipeEditor recipe={{ id: uid(), name: '', items: [], servings: 1, updatedAt: 0 }} isNew />)}
        >
          <Icon name="plus" size={16} /> New <span key={tab} className="fade">{tab === 'foods' ? 'food' : 'meal'}</span>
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
      <Swap id={tab} order={tab === 'foods' ? 0 : 1} className="wide">
        {tab === 'foods' &&
          (foods.length ? (
            <SavedList>
              {foods.map((f) => {
                // One pack, bowl or slice pair, as you'd eat it. Only a food without a serving falls back to 100g, and says so.
                const serving = f.servings[0]
                const n = serving ? scale(f.n, serving.grams / 100) : f.n
                const sub = [f.brand, !serving && '100g'].filter(Boolean).join(', ')
                return <SavedRow key={f.id} name={f.name} sub={sub} n={n} onOpen={() => nav.push(<FoodEditor food={f} />)} />
              })}
            </SavedList>
          ) : (
            <Empty icon="leaf" title="Nothing saved yet" body="Create a food by hand, or scan a label while logging. It lands here for next time." />
          ))}
        {tab === 'meals' &&
          (recipes.length ? (
            <SavedList>
              {recipes.map((r) => {
                return (
                  <SavedRow
                    key={r.id}
                    name={r.name}
                    sub={`${r.items.length} food${r.items.length === 1 ? '' : 's'}`}
                    n={recipeTotal(r)}
                    onOpen={() => nav.push(<RecipeEditor recipe={r} />)}
                  />
                )
              })}
            </SavedList>
          ) : (
            <Empty icon="bowl" title="No meals yet" body="Put the foods you eat together into one meal, then log them all at once." />
          ))}
      </Swap>
    </div>
  )
}

function SavedList({ children }: { children: ReactNode }) {
  return <div className="card list">{children}</div>
}

function SavedRow({ onOpen, ...facts }: { name: string; sub?: string; n: Nutrients; onOpen: () => void }) {
  return (
    <button className="row" onClick={onOpen}>
      <FoodFacts {...facts} />
    </button>
  )
}
