import { useLiveQuery } from 'dexie-react-hooks'
import { db, getSetting, type Food, type Recipe } from './db'

const seen = new Map<string, unknown>()

/**
 * A live query that remembers its last answer, so a page opens already filled in.
 * Without it every page slides in empty and its content jumps into place partway.
 * While a new key loads, the previous answer stays up rather than a blank.
 */
export function useLive<T>(key: string, query: () => Promise<T> | T): T | undefined {
  const live = useLiveQuery(async () => {
    const value = await query()
    seen.set(key, value)
    return { key, value }
  }, [key])
  if (live?.key === key) return live.value
  return seen.has(key) ? (seen.get(key) as T) : live?.value
}

const visibleFoods = () => db.foods.filter((f) => !f.deleted && !f.hidden).toArray()
const allRecipes = () => db.recipes.filter((r) => !r.deleted).sortBy('name')

const NO_FOODS: Food[] = []
const NO_RECIPES: Recipe[] = []
export const useFoods = () => useLive('foods', visibleFoods) ?? NO_FOODS
export const useRecipes = () => useLive('recipes', allRecipes) ?? NO_RECIPES
export const useSetting = <T>(key: string, fallback: T) => useLive(`setting:${key}`, () => getSetting(key, fallback))

/** Read the lists other pages open with, before anyone taps through to them. */
export async function warmLists() {
  const [foods, recipes] = await Promise.all([visibleFoods(), allRecipes()])
  if (!seen.has('foods')) seen.set('foods', foods)
  if (!seen.has('recipes')) seen.set('recipes', recipes)
}
