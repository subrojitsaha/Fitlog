import { useState } from 'react'
import { friendlyDate, shiftDate } from '../lib/dates'
import { fmt, NUTRIENTS, type NutrientKey } from '../lib/nutrients'
import { totals, useDayKcal, useEntries, useGoals } from '../lib/stats'
import { FoodBowl, MacroArt, Meter } from './Today'
import { Icon, PanelHeader } from './ui'

/** Limits sit apart from targets, because less is better there. */
const GROUPS: { title: string; goal: 'Target' | 'Limit'; keys: NutrientKey[] }[] = [
  { title: 'Daily limits', goal: 'Limit', keys: ['sugar', 'satFat', 'transFat', 'cholesterol', 'sodium'] },
  { title: 'Fibre and minerals', goal: 'Target', keys: ['fiber', 'potassium', 'calcium', 'iron', 'magnesium', 'zinc', 'phosphorus'] },
  { title: 'Vitamins', goal: 'Target', keys: ['vitA', 'vitC', 'vitD', 'vitE', 'vitB6', 'vitB12', 'folate'] },
]

const MACROS = [
  { kind: 'protein', label: 'Protein' },
  { kind: 'carbs', label: 'Carbs' },
  { kind: 'fat', label: 'Fat' },
] as const

export function NutrientsDay({ date: start }: { date: string }) {
  const [date, setDate] = useState(start)
  const entries = useEntries(date)
  const dayKcal = useDayKcal(date)
  const goals = useGoals()
  const t = totals(entries)
  const kcal = t.kcal ?? 0
  const kcalLeft = Math.round(dayKcal.goal) - Math.round(kcal)
  // Only what the day's foods actually list. A row with no data says nothing, so it's left out.
  const groups = GROUPS.map((g) => ({ ...g, keys: g.keys.filter((k) => t[k] != null) })).filter((g) => g.keys.length)

  return (
    <>
      <PanelHeader
        title={
          <span className="day-switch">
            <button aria-label="Previous day" onClick={() => setDate(shiftDate(date, -1))}>
              <Icon name="chevron-left" size={20} />
            </button>
            <span>{friendlyDate(date)}</span>
            <button aria-label="Next day" onClick={() => setDate(shiftDate(date, 1))}>
              <Icon name="chevron-right" size={20} />
            </button>
          </span>
        }
      />
      <div className="panel-body nutrients">
        <h2 className="detail-title">Nutrients</h2>

        <section className="nu-card nu-sum" aria-label="Calories and macros">
          <div className="nu-kcal">
            <h3><FoodBowl /> Calories</h3>
            <p className={kcalLeft < 0 ? 'over' : ''}>
              <b>{Math.abs(kcalLeft)}</b> {kcalLeft < 0 ? 'over' : 'left'}
            </p>
            <p>{Math.round(dayKcal.goal)} target</p>
          </div>
          <Meter value={kcal} max={dayKcal.goal} color={kcalLeft < 0 ? 'var(--over)' : 'var(--primary)'} />
          <div className="nu-macros">
            {MACROS.map(({ kind, label }) => {
              const target = Math.round(goals[kind])
              const left = target - Math.round(t[kind] ?? 0)
              return (
                <div key={kind} className={kind}>
                  <h3><MacroArt kind={kind} /> {label}</h3>
                  <p className={left < 0 ? 'over' : ''}>
                    <b>{Math.abs(left)}g</b> {left < 0 ? 'over' : 'left'}
                  </p>
                  <p>{target}g target</p>
                </div>
              )
            })}
          </div>
        </section>

        {groups.map((g) => (
          <section key={g.title} className="nu-card">
            <table className="nu-table">
              <thead>
                <tr>
                  <th scope="col"><h3>{g.title}</h3></th>
                  <th scope="col">{g.goal}</th>
                  <th scope="col">Left</th>
                </tr>
              </thead>
              <tbody>
                {g.keys.map((key) => {
                  const d = NUTRIENTS.find((n) => n.key === key)!
                  const dv = d.dv ?? 0
                  return (
                    <tr key={key}>
                      <th scope="row">{d.label}</th>
                      <td>{fmt(dv) + d.unit}</td>
                      <Left value={t[key] ?? 0} goal={dv} unit={d.unit} limit={d.limit} />
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
        ))}
        <p className="nu-note">
          {groups.length
            ? 'These use general daily values for adults, and count only the foods that list them.'
            : 'Vitamins, minerals and daily limits show here once a food that lists them is logged.'}
        </p>
      </div>
    </>
  )
}

function Left({ value, goal, unit, limit }: { value: number; goal: number; unit: string; limit?: boolean }) {
  if (value > goal && limit) return <td className="over">{fmt(value - goal)}{unit} over</td>
  if (value >= goal && !limit) return <td className="met">Met</td>
  return <td className="left">{fmt(goal - value)}{unit}</td>
}
