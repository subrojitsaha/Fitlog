import type { Nutrients } from '../lib/nutrients'

/** What it is on the left, what's in it on the right. The same in every list of foods. */
export function FoodFacts({ name, sub, n }: { name: string; sub?: string; n: Nutrients }) {
  return (
    <>
      <span className="row-main">
        <span className="row-title">{name}</span>
        {sub && <span className="row-sub">{sub}</span>}
      </span>
      <span className="sv-side">
        <span className="sv-kcal">{Math.round(n.kcal ?? 0)} cal</span>
        <span className="row-sub">{Math.round(n.protein ?? 0)}g protein</span>
      </span>
    </>
  )
}
