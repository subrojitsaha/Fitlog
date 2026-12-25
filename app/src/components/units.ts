export interface Unit {
  label: string
  grams: number
  guess?: true
}

/** A unit as the amount control shows it. */
export interface Choice {
  unit: Unit
  name: string
  /** Pieces in one serving: "2 slices" is entered as slices, so 2 on screen is 1 serving. */
  count: number
}

export const GRAMS: Unit = { label: 'g', grams: 1 }

/** The ways a food can be counted. Grams only when its weight is known. */
export const unitsOf = (servings: Unit[]): Unit[] => (servings.some((s) => s.guess) ? servings : [...servings, GRAMS])

/** The line under an amount: its weight, or just the unit when the weight isn't known. */
export const amountNote = (c: Choice, amount: number) => (c.unit.label === 'g' ? 'grams' : c.unit.guess || !(c.unit.grams > 0) ? plural(tidy(amount * c.count), c.name.toLowerCase()) : `${Math.round(amount * c.unit.grams)}g in total`)

export function choice(unit: Unit): Choice {
  if (unit.label === 'g') return { unit, name: 'Grams', count: 1 }
  const [, n, rest] = unit.label.trim().match(/^(\d+(?:\.\d+)?)\s+(\D.*)$/) ?? [, '1', unit.label.trim() || 'Serving']
  const name = rest === 'ml' ? rest : rest[0].toUpperCase() + rest.slice(1)
  return { unit, name, count: Number(n) || 1 }
}

/** Units counted in tens rather than ones. */
export const isFine = (u: Unit) => u.label === 'g' || u.label === 'ml'

/** Whole servings, with a half below one. */
export const servingStep = (dir: 1 | -1, v: number) => (dir > 0 && v < 1 ? 1 : v + dir)

export const tidy = (v: number) => Math.round(v * 100) / 100

/** "1 pack", "2 packs". Sizes and spoon measures stay as they are. */
export const many = (v: number, name: string) => `${v} ${plural(v, name)}`

const plural = (v: number, name: string) => (v > 1 && !/(s|ml|tbsp|tsp|small|medium|large|\W)$/.test(name) ? `${name}s` : name)
