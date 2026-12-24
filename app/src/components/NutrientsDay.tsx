import { useState } from 'react'
import { friendlyDate, shiftDate } from '../lib/dates'
import { fmt, NUTRIENTS, type NutrientKey, type Nutrients } from '../lib/nutrients'
import { totals, useDayKcal, useEntries, useGoals } from '../lib/stats'
import { MacroArt, Meter } from './Today'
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
          <h3>Calories</h3>
          <Amount left={kcalLeft} target={dayKcal.goal} unit="" />
          <Meter value={kcal} max={dayKcal.goal} color={kcalLeft < 0 ? 'var(--over)' : 'var(--primary)'} />
          <div className="nu-macros">
            {MACROS.map(({ kind, label }) => (
              <div key={kind} className={kind}>
                <h3><MacroArt kind={kind} /> {label}</h3>
                <Amount left={Math.round(goals[kind]) - Math.round(t[kind] ?? 0)} target={goals[kind]} unit="g" />
              </div>
            ))}
          </div>
        </section>

        {groups.length > 0 && (
          <div className="nu-card nu-groups">
            {groups.map((g) => (
              <Group key={g.title} {...g} t={t} />
            ))}
          </div>
        )}
        <p className="nu-note">
          {groups.length
            ? 'These use general daily values for adults, and count only the foods that list them.'
            : 'Vitamins, minerals and daily limits show here once a food that lists them is logged.'}
        </p>
      </div>
    </>
  )
}

function Amount({ left, target, unit }: { left: number; target: number; unit: string }) {
  return (
    <p className={left < 0 ? 'over' : ''}>
      <b>{Math.abs(left)}{unit}</b> {left < 0 ? 'over' : 'left of'} {Math.round(target)}{unit}
    </p>
  )
}

/** One line that answers "am I fine?"; the numbers open under it. */
function Group({ title, goal, keys, t }: { title: string; goal: string; keys: NutrientKey[]; t: Nutrients }) {
  const [open, setOpen] = useState(false)
  const rows = keys.map((key) => ({ ...NUTRIENTS.find((n) => n.key === key)!, v: t[key] ?? 0 }))
  const over = rows.filter((d) => d.limit && d.v > d.dv!).length
  const met = rows.filter((d) => !d.limit && d.v >= d.dv!).length
  return (
    <section>
      <button className="nu-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <h3>{title}</h3>
        {goal === 'Limit' ? <span className={over ? 'over' : ''}>{over ? `${over} over` : 'None over'}</span> : <span>{met} of {rows.length} met</span>}
        <Icon name="chevron-down" size={18} />
      </button>
      {open && (
        <table className="nu-table" aria-label={title}>
          <thead>
            <tr>
              <td />
              <th scope="col">{goal}</th>
              <th scope="col">Left</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((d) => (
              <tr key={d.key}>
                <th scope="row">{d.label}</th>
                <td>{fmt(d.dv) + d.unit}</td>
                <Left value={d.v} goal={d.dv!} unit={d.unit} limit={d.limit} />
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  )
}

function Left({ value, goal, unit, limit }: { value: number; goal: number; unit: string; limit?: boolean }) {
  if (value > goal && limit) return <td className="over">{fmt(value - goal)}{unit} over</td>
  if (value >= goal && !limit) return <td className="met">Met</td>
  return <td className="left">{fmt(goal - value)}{unit}</td>
}
