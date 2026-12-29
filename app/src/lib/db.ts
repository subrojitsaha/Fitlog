import Dexie, { type Table } from 'dexie'
import type { Nutrients } from './nutrients'
import { scale, sum } from './nutrients'

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snacks'
export const MEAL_SLOTS: { key: MealSlot; label: string }[] = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
  { key: 'snacks', label: 'Snacks' },
]

export type FoodSource = 'custom' | 'label' | 'ifct' | 'off' | 'usda'

/** Fields every backed-up record carries. */
interface Synced {
  id: string
  updatedAt: number
  deleted?: boolean
  /** 1 = changed since the last backup. */
  dirty?: number
}

export interface Serving {
  label: string
  grams: number
  /** Nobody said what it weighs. The grams are only a stand-in, so they are never shown and the food can't be counted in grams. */
  guess?: true
}

export interface Food extends Synced {
  name: string
  /** Changed in the app: sheet sync leaves it as is. */
  edited?: boolean
  brand?: string
  /** Free-text group from the food sheet, e.g. Snack or Protein. */
  category?: string
  /** One-off food from the sheet: used for diary entries, kept out of food lists and search. */
  hidden?: boolean
  source: FoodSource
  /** Per 100 g. */
  n: Nutrients
  servings: Serving[]
  /** True for foods the user created or saved; false for cached search results. */
  mine: boolean
  lastUsed?: number
  /** Last logged portion, offered again next time. */
  lastAmount?: number
  lastUnit?: string
}

export interface RecipeItem {
  foodId?: string
  name: string
  grams: number
  /** Per 100 g snapshot, so the meal keeps working if the food changes. */
  n: Nutrients
  brand?: string
  servings?: Serving[]
  /** The unit the amount was entered in: a serving label, or g. */
  unit?: string
  /** Changed inside the meal: keeps its own values instead of following the saved food. */
  own?: boolean
}

export interface Recipe extends Synced {
  /** Deleted by hand in the app, so the sheet doesn't bring it back. */
  removed?: boolean
  name: string
  items: RecipeItem[]
  /** How many servings the whole meal makes. */
  servings: number
  /** Optional cooked weight of the whole meal, so it can be logged by grams. */
  cookedGrams?: number
  lastUsed?: number
}

export interface Entry extends Synced {
  date: string
  meal: MealSlot
  name: string
  sub?: string
  source: FoodSource | 'recipe' | 'quick'
  refId?: string
  amount: number
  unit: string
  /** Grams in one unit, or null when the unit is a recipe serving / quick add. */
  gramsPerUnit: number | null
  /** Nutrients for one unit. */
  per: Nutrients
  /** Per 100 g, kept so the unit can be changed later. */
  per100?: Nutrients
  servings?: Serving[]
  createdAt: number
  /** For entries from the sheet's Log tab: the row as last imported. */
  src?: string
}

export interface StepDay extends Synced {
  date: string
  steps: number
  /** Active energy burned that day, from Apple Health (cal). */
  active?: number
  source?: string
}

export interface Goals extends Synced {
  kcal: number
  protein: number
  carbs: number
  fat: number
  steps: number
  /** Macro split in % of calories; grams above are worked out from these. */
  pct?: { protein: number; carbs: number; fat: number }
  /** Share of active calories added to the day's calorie target, 0-100. */
  activePct?: number
}

export interface Setting {
  key: string
  value: unknown
}

/** The grams add up to the calories: 24% protein, 47% carbs, 29% fat, as the Daily goals page shows them. */
export const DEFAULT_GOALS: Goals = { id: 'goals', kcal: 2000, protein: 120, carbs: 235, fat: 64, steps: 10000, updatedAt: 0 }

class FitlogDB extends Dexie {
  foods!: Table<Food, string>
  recipes!: Table<Recipe, string>
  entries!: Table<Entry, string>
  steps!: Table<StepDay, string>
  prefs!: Table<Goals, string>
  settings!: Table<Setting, string>

  constructor() {
    super('mypal') // Original name kept: renaming it would start an empty database.
    this.version(1).stores({
      foods: 'id, name, source, mine, lastUsed, dirty',
      recipes: 'id, name, lastUsed, dirty',
      entries: 'id, date, dirty',
      steps: 'id, date, dirty',
      prefs: 'id, dirty',
      settings: 'key',
    })
  }
}

export const db = new FitlogDB()

export const SYNCED_TABLES = ['foods', 'recipes', 'entries', 'steps', 'prefs'] as const
export type SyncedTable = (typeof SYNCED_TABLES)[number]

export function uid(): string {
  return crypto.randomUUID()
}

/** Save a record locally and mark it for backup. */
export async function save<T extends Synced>(table: Table<T, string>, rec: T): Promise<T> {
  const next = { ...rec, updatedAt: Date.now(), dirty: 1 }
  await table.put(next)
  onSave()
  return next
}

export async function softDelete<T extends Synced>(table: Table<T, string>, id: string) {
  const rec = await table.get(id)
  if (!rec) return
  await save(table, { ...rec, deleted: true })
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const row = await db.settings.get(key)
  return (row?.value as T) ?? fallback
}

export async function setSetting(key: string, value: unknown) {
  await db.settings.put({ key, value })
}

export function entryTotal(e: Entry): Nutrients {
  return scale(e.per, e.amount)
}

export function recipeTotal(r: Pick<Recipe, 'items'>): Nutrients {
  return sum(r.items.map((i) => scale(i.n, i.grams / 100)))
}

/** The serving an amount in a meal is shown in: the one it was entered in, else one it is a whole number of. None means grams. */
export function itemServing(it: Pick<RecipeItem, 'grams' | 'unit'>, servings: Serving[] = [], grams = it.grams): Serving | undefined {
  const guess = servings.find((s) => s.guess)
  if (guess) return guess
  if (it.unit === 'g') return undefined
  const named = servings.find((s) => s.label === it.unit && s.grams > 0)
  if (named) return named
  return servings.find((s) => s.grams > 0 && Math.abs(grams / s.grams - Math.round(grams / s.grams)) < 0.01 && grams / s.grams >= 1)
}

/** What a serving of unknown weight is stored as. */
export const STAND_IN = 100

/** A food got its real weight, so the meals that use it need the same change to keep their portions. */
export async function reweighInMeals(foodId: string, by: number) {
  for (const r of await db.recipes.toArray()) {
    if (r.deleted || !r.items.some((i) => i.foodId === foodId && !i.own)) continue
    await save(db.recipes, { ...r, items: r.items.map((i) => (i.foodId === foodId && !i.own ? { ...i, grams: i.grams * by } : i)) })
  }
}

export function recipeGrams(r: Pick<Recipe, 'items'>): number {
  return r.items.reduce((a, i) => a + i.grams, 0)
}

// Set by backup.ts, to avoid a circular import.
let onSave = () => {}
export function whenSaved(fn: () => void) {
  onSave = fn
}

/**
 * A saved meal logged to the diary becomes one entry per ingredient, so each can be edited on its own.
 * `factor` scales the whole meal (1 = the meal as saved).
 */
export async function recipeToEntries(
  recipe: Recipe,
  factor: number,
  base: { date: string; meal: MealSlot; idBase?: string; src?: string; createdAt?: number },
): Promise<Entry[]> {
  const out: Entry[] = []
  for (let i = 0; i < recipe.items.length; i++) {
    const it = recipe.items[i]
    const food = it.foodId ? await db.foods.get(it.foodId) : undefined
    const live = food && !food.deleted && !it.own ? food : undefined
    const n = live?.n ?? it.n
    const servings = live?.servings ?? it.servings ?? food?.servings ?? []
    const grams = Math.round(it.grams * factor * 10) / 10
    const sv = itemServing(it, servings, grams)
    const unit = sv ? { label: sv.label, grams: sv.grams } : { label: 'g', grams: 1 }
    out.push({
      id: base.idBase ? `${base.idBase}:${i}` : uid(),
      date: base.date,
      meal: base.meal,
      name: it.name,
      sub: (live ? live.brand : it.brand) || undefined,
      source: food?.source ?? 'custom',
      refId: food?.id ?? it.foodId,
      amount: Math.round((grams / unit.grams) * 100) / 100,
      unit: unit.label,
      gramsPerUnit: unit.grams,
      per: scale(n, unit.grams / 100),
      per100: n,
      servings,
      createdAt: (base.createdAt ?? Date.now()) + i,
      updatedAt: 0,
      src: base.src,
    })
  }
  return out
}

/**
 * Foods logged from a saved meal used to carry the meal's name where the brand goes. This gives them their brand.
 * A line that is no food's brand, on an entry with a saved food behind it, was such a name, also when the meal has been renamed since.
 */
export async function mealNamesToBrands(): Promise<number> {
  const [foods, recipes] = await Promise.all([db.foods.toArray(), db.recipes.toArray()])
  const byId = new Map(foods.map((f) => [f.id, f]))
  const brands = new Set(foods.map((f) => f.brand).filter(Boolean))
  const old = await db.entries.filter((e) => !e.deleted && e.source !== 'recipe' && !!e.sub && !brands.has(e.sub)).toArray()
  let n = 0
  for (const e of old) {
    const items = recipes.filter((r) => r.name === e.sub).flatMap((r) => r.items)
    const food = e.refId ? byId.get(e.refId) : undefined
    if (!food && !items.length) continue
    const brand = food?.brand || items.find((i) => i.name === e.name)?.brand
    if (!items.length && !brand) continue
    await save(db.entries, { ...e, sub: brand || undefined })
    n++
  }
  return n
}

/** Split any diary entry that is still a whole meal into its ingredients (meals logged before this was the default). */
export async function expandRecipeEntries(): Promise<number> {
  const old = await db.entries.filter((e) => e.source === 'recipe' && !e.deleted).toArray()
  let n = 0
  for (const e of old) {
    const r = e.refId ? await db.recipes.get(e.refId) : undefined
    if (!r || r.deleted || !r.items.length) continue
    const weight = r.cookedGrams || recipeGrams(r)
    const grams = e.gramsPerUnit != null ? e.amount * e.gramsPerUnit : (e.amount * weight) / (r.servings || 1)
    const factor = grams / (weight || 1)
    const idBase = e.id.startsWith('sheetlog:') ? e.id : undefined
    for (const x of await recipeToEntries(r, factor, { date: e.date, meal: e.meal, idBase, src: e.src, createdAt: e.createdAt })) await save(db.entries, x)
    await save(db.entries, { ...e, deleted: true })
    n++
  }
  return n
}

/** The default step goal went from 8,000 to 10,000. Goals saved with the old default move once; later edits are kept. */
export async function raiseDefaultSteps() {
  if (await getSetting('steps10k', false)) return
  const goals = await db.prefs.get('goals')
  if (goals?.steps === 8000) await save(db.prefs, { ...goals, steps: 10000 })
  await setSetting('steps10k', true)
}
