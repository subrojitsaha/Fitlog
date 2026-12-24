import { useState, type ReactNode } from 'react'
import { friendlyDate, shiftDate } from '../lib/dates'
import { fmt, NUTRIENTS, type NutrientKey } from '../lib/nutrients'
import { totals, useDayKcal, useEntries, useGoals } from '../lib/stats'
import { FoodBowl, MacroArt, Meter, MiniRing } from './Today'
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
  const missing = entries.filter((e) => e.source === 'quick' || Object.keys(e.per ?? {}).length <= 4).length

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

        <section className="nu-card" aria-label="Calories and macros">
          <Row name="Calories" art={<span className="dc-icon"><FoodBowl /></span>} value={kcal} goal={dayKcal.goal} unit="">
            <Meter value={kcal} max={dayKcal.goal} color={kcal > dayKcal.goal ? 'var(--over)' : 'var(--primary)'} />
          </Row>
          {MACROS.map(({ kind, label }) => (
            <Row
              key={kind}
              name={label}
              kind={kind}
              art={
                <MiniRing value={t[kind] ?? 0} max={goals[kind]} color={`var(--${kind})`} label="">
                  <MacroArt kind={kind} />
                </MiniRing>
              }
              value={t[kind] ?? 0}
              goal={goals[kind]}
              unit="g"
            />
          ))}
        </section>

        {missing > 0 && (
          <p className="nu-note">
            {missing} item{missing === 1 ? ' has' : 's have'} only calories and macros, so the numbers below read low.
          </p>
        )}

        {GROUPS.map((g) => (
          <section key={g.title} className="nu-card">
            <table className="nu-table">
              <caption>{g.title}</caption>
              <thead>
                <tr>
                  <th scope="col"><span className="sr-only">Nutrient</span></th>
                  <th scope="col">Eaten</th>
                  <th scope="col">{g.goal}</th>
                  <th scope="col">Left</th>
                </tr>
              </thead>
              <tbody>
                {g.keys.map((key) => {
                  const d = NUTRIENTS.find((n) => n.key === key)!
                  const v = t[key]
                  const dv = d.dv ?? 0
                  return (
                    <tr key={key}>
                      <th scope="row">{d.label}</th>
                      {/* A dash means no food that day lists this nutrient, which isn't the same as zero. */}
                      <td className="eaten">{v == null ? '–' : fmt(v) + d.unit}</td>
                      <td>{fmt(dv) + d.unit}</td>
                      <Left value={v} goal={dv} unit={d.unit} limit={d.limit} />
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </section>
        ))}
        <p className="nu-note">Limits and targets for these are general daily values for adults. Calories and macros use your own goals.</p>
      </div>
    </>
  )
}

function Row({ name, kind = '', art, value, goal, unit, children }: { name: string; kind?: string; art: ReactNode; value: number; goal: number; unit: string; children?: ReactNode }) {
  const eaten = Math.round(value)
  const target = Math.round(goal)
  const left = target - eaten
  return (
    <div className={`nu-row ${kind}`}>
      {art}
      <div className="nu-main">
        <h3>{name}</h3>
        <dl>
          <div>
            <dt>Eaten</dt>
            <dd>{eaten}{unit}</dd>
          </div>
          <div>
            <dt>Target</dt>
            <dd>{target}{unit}</dd>
          </div>
          <div className={left < 0 ? 'over' : ''}>
            <dt>{left < 0 ? 'Over' : 'Left'}</dt>
            <dd>{Math.abs(left)}{unit}</dd>
          </div>
        </dl>
      </div>
      {children}
    </div>
  )
}

function Left({ value, goal, unit, limit }: { value?: number; goal: number; unit: string; limit?: boolean }) {
  if (value == null) return <td>–</td>
  if (value > goal && limit) return <td className="over">{fmt(value - goal)}{unit} over</td>
  if (value >= goal && !limit) return <td className="met">Met</td>
  return <td>{fmt(goal - value)}{unit}</td>
}
