import { totals, useEntries } from '../lib/stats'

/**
 * Light from above the screen. The top edge is one flat colour, the same one the status bar takes
 * (see StatusBarTint in App), so there is no seam. Below it, one slow light per macro, sized by its share of the calories.
 */
export function SkyGlow({ date }: { date: string }) {
  const t = totals(useEntries(date))
  const cals = { protein: (t.protein ?? 0) * 4, carbs: (t.carbs ?? 0) * 4, fat: (t.fat ?? 0) * 9 }
  const sum = cals.protein + cals.carbs + cals.fat
  return (
    <div className="sky-glow" aria-hidden="true">
      <div className="sky-lights">
        {sum > 0 &&
          (['fat', 'protein', 'carbs'] as const)
            .filter((k) => cals[k] > 0)
            .map((k) => <i key={k} className={k} style={{ opacity: 0.55 + 0.45 * (cals[k] / sum) }} />)}
      </div>
    </div>
  )
}
