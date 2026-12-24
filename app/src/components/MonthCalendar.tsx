import { useState } from 'react'
import { parseISODate, toISODate, today } from '../lib/dates'
import { DoneTick } from './WeekStrip'
import { Swap } from './motion'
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
  return (
    <div className="cal">
      <div className="cal-head">
        <button className="cal-arrow" aria-label="Previous month" onClick={() => shift(-1)}>
          <Icon name="chevron-left" size={20} />
        </button>
        <h2 key={month.getTime()} className="fade">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</h2>
        <button className="cal-arrow" aria-label="Next month" onClick={() => shift(1)}>
          <Icon name="chevron-right" size={20} />
        </button>
        <button className="cal-today" aria-label="Go to today" onClick={() => { onPick(t); nav.pop() }}>
          <TodayIcon day={parseISODate(t).getDate()} />
        </button>
      </div>
      <div className="cal-grid">
        {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((w, i) => (
          <span key={i} className="cal-wd">{w}</span>
        ))}
      </div>
      <Swap id={toISODate(month)} order={month.getTime()} className="wide cal-month" fit>
        <div className="cal-grid">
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
      </Swap>
    </div>
  )
}

/** Calendar page showing today's date. */
function TodayIcon({ day }: { day: number }) {
  return (
    <svg className="ic ic-pop" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
      <rect x="3.5" y="5" width="17" height="16" rx="4.5" />
      <path d="M8 2.8v4M16 2.8v4" />
      <text x="12" y="17.3" textAnchor="middle" fontSize="9.5" fontWeight="700" fill="currentColor" stroke="none">{day}</text>
    </svg>
  )
}
