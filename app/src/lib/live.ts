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

/**
 * Meals as the app shows them: always one serving, each food with its saved food's current values
 * unless it was changed inside the meal.
 */
async function allRecipes(): Promise<Recipe[]> {
  const list = await db.recipes.filter((r) => !r.deleted).sortBy('name')
  const ids = [...new Set(list.flatMap((r) => r.items.flatMap((i) => i.foodId ?? [])))]
  const foods = new Map((await db.foods.bulkGet(ids)).flatMap((f) => (f && !f.deleted ? [[f.id, f] as const] : [])))
  return list.map((r) => ({
    ...r,
    servings: 1,
    cookedGrams: undefined,
    items: r.items.map((i) => {
      const f = i.own ? undefined : foods.get(i.foodId ?? '')
      const grams = Math.round((i.grams / (r.servings || 1)) * 100) / 100
      return f ? { ...i, grams, n: f.n, brand: f.brand, servings: f.servings } : { ...i, grams }
    }),
  }))
}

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
