import { useRef, useState } from 'react'
import { parseISODate, shiftDate, today } from '../lib/dates'
import { Icon } from './ui'

/** Space between days, and between weeks. Matches .week-track and .week-page. */
const WEEK_GAP = 2

/** Seven-day strip. Each logged day gets a tick, others an empty circle. Drag sideways or use the arrows to slide to another week. */
export function WeekStrip({ date, setDate, logged }: { date: string; setDate: (d: string) => void; logged: Set<string> }) {
  const t = today()
  // Sunday-to-Saturday week containing the selected date, with its neighbours on both sides so a drag never shows a gap.
  const sunday = shiftDate(date, -parseISODate(date).getDay())
  const weeks = [-7, 0, 7].map((offset) => ({ offset, start: shiftDate(sunday, offset), picked: shiftDate(date, offset) }))
  const viewRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; at: number; axis: '' | 'x' | 'y' } | null>(null)
  const [dx, setDx] = useState(0)
  const [anim, setAnim] = useState(false)
  const busy = useRef(false)

  const settle = () => {
    setAnim(true)
    setDx(0)
  }
  // Glide to the neighbouring week, then make it the middle one. It is already in place, so nothing moves.
  const slide = (dir: 1 | -1) => {
    if (busy.current) return
    busy.current = true
    setAnim(true)
    setDx(-dir * ((viewRef.current?.offsetWidth ?? 320) + WEEK_GAP))
    window.setTimeout(() => {
      setAnim(false)
      setDx(0)
      setDate(shiftDate(date, dir * 7))
      busy.current = false
    }, 280)
  }

  return (
    <div className="week">
      <button className="week-arrow" aria-label="Previous week" onClick={() => slide(-1)}>
        <Icon name="chevron-left" size={16} />
      </button>
      <div
        className="week-view"
        ref={viewRef}
        onTouchStart={(e) => {
          if (busy.current) return
          drag.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, at: e.timeStamp, axis: '' }
          setAnim(false)
        }}
        onTouchMove={(e) => {
          const g = drag.current
          if (!g) return
          const mx = e.touches[0].clientX - g.x
          const my = e.touches[0].clientY - g.y
          if (!g.axis && (Math.abs(mx) > 6 || Math.abs(my) > 6)) g.axis = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'
          if (g.axis === 'x') setDx(mx)
        }}
        onTouchEnd={(e) => {
          const g = drag.current
          drag.current = null
          if (!g || g.axis !== 'x') return
          const mx = e.changedTouches[0].clientX - g.x
          const flick = Math.abs(mx) / Math.max(1, e.timeStamp - g.at) > 0.4 && Math.abs(mx) > 20
          if (flick || Math.abs(mx) > 90) slide(mx < 0 ? 1 : -1)
          else settle()
        }}
        onTouchCancel={() => {
          drag.current = null
          settle()
        }}
      >
        <div className={`week-track${anim ? ' anim' : ''}`} style={{ transform: `translateX(calc(-100% - ${WEEK_GAP}px + ${dx}px))` }}>
          {weeks.map(({ offset, start, picked }) => (
            <div key={start} className="week-page" inert={offset !== 0}>
              <span className="week-pill" aria-hidden="true" style={{ transform: `translateX(calc(${parseISODate(picked).getDay()} * (100% + ${WEEK_GAP}px)))` }} />
              {Array.from({ length: 7 }, (_, i) => shiftDate(start, i)).map((day) => {
                const dd = parseISODate(day)
                const cls = ['week-day', day === picked ? 'sel' : '', day === t ? 'today' : '', day > t ? 'future' : ''].join(' ')
                return (
                  <button key={day} className={cls} onClick={() => setDate(day)} aria-label={dd.toDateString() + (logged.has(day) ? ', logged' : '')} aria-pressed={day === date}>
                    <span className="wd">{dd.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
                    {logged.has(day) ? <DoneTick /> : <i className="tick-empty" />}
                  </button>
                )
              })}
            </div>
          ))}
        </div>
      </div>
      <button className="week-arrow" aria-label="Next week" onClick={() => slide(1)}>
        <Icon name="chevron-right" size={16} />
      </button>
    </div>
  )
}

/** Small illustrated tick for a day that has diary entries. */
export function DoneTick() {
  return (
    <svg className="art a-tick done-tick" viewBox="0 0 18 18" width="22" height="22" aria-label="Logged">
      <defs>
        <linearGradient id="tick-g" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#4BD38A" />
          <stop offset="1" stopColor="#1E9E5B" />
        </linearGradient>
      </defs>
      <circle cx="9" cy="9" r="8.5" fill="url(#tick-g)" />
      <path d="M3.6 6.4a6 6 0 0 1 6-3.6" stroke="#fff" strokeOpacity=".45" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <path d="M5.2 9.3l2.5 2.4 5-5.2" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
