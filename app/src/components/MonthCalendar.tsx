import { useState } from 'react'
import { parseISODate, toISODate, today } from '../lib/dates'
import { DoneTick } from './WeekStrip'
import { Icon, useNav } from './ui'

/** Month view opened from the Home title. Tap a date to jump to it. */
export function MonthCalendar({ date, logged, onPick }: { date: string; logged: Set<string>; onPick: (d: string) => void }) {
  const nav = useNav()
  const t = today()
  const sel = parseISODate(date)
  const [month, setMonth] = useState(new Date(sel.getFullYear(), sel.getMonth(), 1))
  const first = month.getDay()
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
  const cells: (string | null)[] = [
    ...Array.from({ length: first }, () => null),
    ...Array.from({ length: daysIn }, (_, i) => toISODate(new Date(month.getFullYear(), month.getMonth(), i + 1))),
  ]
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))
  const count = cells.filter((c) => c && logged.has(c)).length
  const awayFromToday = date !== t || toISODate(month).slice(0, 7) !== t.slice(0, 7)
  return (
    <div className="cal">
      <div className="cal-head">
        <div className="cal-title">
          <h2>{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
          <span>{count} {count === 1 ? 'day' : 'days'} logged</span>
        </div>
        {awayFromToday && (
          <button className="cal-today" onClick={() => { onPick(t); nav.pop() }}>Today</button>
        )}
        <button className="cal-arrow" aria-label="Previous month" onClick={() => shift(-1)}>
          <Icon name="chevron-left" size={20} />
        </button>
        <button className="cal-arrow" aria-label="Next month" onClick={() => shift(1)}>
          <Icon name="chevron-right" size={20} />
        </button>
      </div>
      <div className="cal-grid">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w, i) => (
          <span key={i} className="cal-wd">{w}</span>
        ))}
        {cells.map((d, i) =>
          d ? (
            <button
              key={d}
              aria-label={parseISODate(d).toDateString() + (logged.has(d) ? ', logged' : '')}
              aria-pressed={d === date}
              className={['cal-day', d === date ? 'sel' : '', d === t ? 'today' : '', d > t ? 'future' : ''].join(' ')}
              onClick={() => {
                onPick(d)
                nav.pop()
              }}
            >
              <span>{parseISODate(d).getDate()}</span>
              {logged.has(d) ? <DoneTick /> : <i className="tick-empty" />}
            </button>
          ) : (
            <span key={'b' + i} />
          ),
        )}
      </div>
    </div>
  )
}
