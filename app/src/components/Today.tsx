import type { ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { db, getSetting, MEAL_SLOTS, entryTotal, save, uid, type Entry, type MealSlot } from '../lib/db'
import { friendlyDate, shiftDate, today } from '../lib/dates'
import { fmt } from '../lib/nutrients'
import { totals, useDayKcal, useEntries, useGoals, useSteps, useStreaks } from '../lib/stats'
import { AddFood } from './AddFood'
import { EntryEditor } from './EntryEditor'
import { NutrientsDay } from './NutrientsDay'
import { Icon, PanelHeader, SwipeAction, SwipeRow, toast, useNav } from './ui'
import { WeekStrip } from './WeekStrip'
import { MonthCalendar } from './MonthCalendar'

export function Today({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const nav = useNav()
  const entries = useEntries(date)
  const goals = useGoals()
  const steps = useSteps(date)
  const day = useDayKcal(date)
  const streaks = useStreaks()
  const t = totals(entries)
  const eaten = t.kcal ?? 0
  const left = day.goal - eaten
  const isToday = date === today()
  const openCalendar = () => nav.push(<MonthCalendar date={date} logged={streaks?.loggedDays ?? new Set()} onPick={setDate} />, { sheet: true })

  return (
    <div className="screen home">
      <header className="today-head">
        <button
          className="today-title"
          aria-label="Open calendar"
          onClick={openCalendar}
        >
          <h1>{friendlyDate(date)}</h1>
          <svg className="title-caret" viewBox="0 0 12 8" width="14" height="10" aria-hidden="true">
            <path d="M1.2 1h9.6a.8.8 0 0 1 .6 1.3L6.6 7.1a.8.8 0 0 1-1.2 0L.6 2.3A.8.8 0 0 1 1.2 1z" fill="currentColor" />
          </svg>
        </button>
        {streaks && (
          <button
            className={`streak-pill${streaks.log.alive ? ' alive' : ''}`}
            aria-label={`${streaks.log.current}-day logging streak. Open calendar`}
            onClick={openCalendar}
          >
            <StreakBolt />
            <b>
              {streaks.log.current} {streaks.log.current === 1 ? 'day' : 'days'}
            </b>
          </button>
        )}
      </header>
      <WeekStrip date={date} setDate={setDate} logged={streaks?.loggedDays ?? new Set()} />

      <section className="day-card" aria-label="Calories">
        <div className="dc-top">
          <span className="dc-icon">
            <FoodBowl />
          </span>
          <div className="dc-main">
            <span className="dc-label">Calories {left >= 0 ? 'left' : 'over'}</span>
            <b className={left < 0 ? 'over' : undefined}>{Math.round(Math.abs(left))}</b>
          </div>
        </div>
        <Meter value={eaten} max={day.goal} color={left < 0 ? 'var(--over)' : 'var(--primary)'} />
        <div className="dc-foot">
          <span>
            <b>{Math.round(eaten)}</b> eaten
          </span>
          <span>
            <b>{Math.round(day.goal)}</b> target
          </span>
        </div>
      </section>

      <section className="macro-tiles" aria-label="Macros">
        <Macro label="Protein" kind="protein" value={t.protein ?? 0} goal={goals.protein} />
        <Macro label="Carbs" kind="carbs" value={t.carbs ?? 0} goal={goals.carbs} />
        <Macro label="Fat" kind="fat" value={t.fat ?? 0} goal={goals.fat} />
      </section>
      <button className="home-link more" onClick={() => nav.push(<NutrientsDay date={date} />)}>
        More nutrients <Icon name="chevron-right" size={16} />
      </button>

      <section className="meals-section meals-widget">
        <div className="section-head meals-top">
          <h2>Meals</h2>
          <button className="home-link" onClick={() => nav.push(<DiaryDay date={date} />)}>
            View diary <Icon name="chevron-right" size={16} />
          </button>
        </div>
        <div className="meal-cards">
          {MEAL_SLOTS.map((m) => (
            <MealCard key={m.key} date={date} meal={m.key} label={m.label} entries={entries.filter((e) => e.meal === m.key)} />
          ))}
        </div>
      </section>
      <section className="meals-section">
        <div className="section-head ornate">
          <Flourish />
          <h2>Tracker</h2>
          <Flourish />
        </div>
        <div className="tracker-tiles">
          <div className="track-tile steps" aria-label="Steps">
            <div className="tt-top">
              <MiniRing value={steps ?? 0} max={goals.steps} color="var(--tt)" label="">
                <Shoe />
              </MiniRing>
              <button className="sw-sync" aria-label="Sync steps from Apple Health" onClick={() => void runStepsShortcut()}>
                <Icon name="sync" size={18} />
              </button>
            </div>
            <span className="sw-label">Steps</span>
            <b className="tt-val">
              {(steps ?? 0).toLocaleString()}
              <small>/{goals.steps.toLocaleString()}</small>
            </b>
          </div>
          <div className="track-tile burned" aria-label="Burned calories">
            <div className="tt-top">
              <span className="aw-icon" aria-hidden="true">
                <Flame />
              </span>
            </div>
            <span className="sw-label">Burned calories</span>
            <b className="tt-val">
              {Math.round(day.active)} <small>cal</small>
            </b>
          </div>
        </div>
      </section>
      {isToday && streaks && !streaks.log.alive && streaks.log.current > 0 && (
        <p className="nudge">Log anything today to keep your {streaks.log.current}-day streak.</p>
      )}
    </div>
  )
}

/** Illustrated bowl for the calorie card, drawn in the same glossy style as the streak flame. */
export function FoodBowl() {
  return (
    <svg viewBox="0 0 36 36" width="34" height="34" aria-hidden="true">
      <defs>
        <linearGradient id="fb-bowl" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#B7A3FF" />
          <stop offset="1" stopColor="#6241EA" />
        </linearGradient>
        <linearGradient id="fb-leaf" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7BE59F" />
          <stop offset="1" stopColor="#1E9E5B" />
        </linearGradient>
        <linearGradient id="fb-tomato" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FF9A62" />
          <stop offset="1" stopColor="#F0472E" />
        </linearGradient>
        <radialGradient id="fb-yolk" cx="0.4" cy="0.35" r="0.7">
          <stop offset="0" stopColor="#FFE07A" />
          <stop offset="1" stopColor="#FFA51F" />
        </radialGradient>
      </defs>
      <path d="M13.5 19C7.5 17.5 5 12.5 6.5 5.5c6 1.5 9.5 6 9 13.5z" fill="url(#fb-leaf)" />
      <path d="M8.5 8.5c2.2 2.8 3.8 6 4.6 9.5" stroke="#fff" strokeOpacity=".45" strokeWidth="1.1" fill="none" strokeLinecap="round" />
      <circle cx="17.5" cy="13.5" r="6.3" fill="url(#fb-tomato)" />
      <path d="M13.8 11.7a4.3 4.3 0 0 1 3.2-2.3" stroke="#fff" strokeOpacity=".6" strokeWidth="1.3" fill="none" strokeLinecap="round" />
      <ellipse cx="25" cy="16" rx="6.3" ry="5.8" fill="#FFF8EC" />
      <circle cx="25.2" cy="15.2" r="3.1" fill="url(#fb-yolk)" />
      <path d="M4 18.5h28c0 6.6-4 11.3-9.5 13h-9C8 29.8 4 25.1 4 18.5z" fill="url(#fb-bowl)" />
      <rect x="3" y="17" width="30" height="3.2" rx="1.6" fill="#D9CEFF" />
      <path d="M7.3 23c.8 2.4 2.3 4.3 4.5 5.6" stroke="#fff" strokeOpacity=".5" strokeWidth="1.4" fill="none" strokeLinecap="round" />
    </svg>
  )
}

export function Meter({ value, max, color }: { value: number; max: number; color: string }) {
  const p = max > 0 ? Math.min(1, value / max) : 0
  return (
    <div className="meter">
      <i style={{ visibility: p > 0 ? 'visible' : 'hidden', transform: `translateX(${(p - 1) * 100}%)`, background: color }} />
    </div>
  )
}

type MacroKind = 'protein' | 'carbs' | 'fat'

const GRAINS = [
  [13.2, 21.5, -32],
  [22.8, 21.5, 32],
  [13.2, 15.2, -32],
  [22.8, 15.2, 32],
  [13.8, 9.2, -28],
  [22.2, 9.2, 28],
] as const

/** Illustrated macro icons, same glossy style as the food bowl and streak flame. */
export function MacroArt({ kind }: { kind: MacroKind }) {
  if (kind === 'protein')
    return (
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <defs>
          <linearGradient id="ma-plate" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#8CF0B4" />
            <stop offset="1" stopColor="#1FA565" />
          </linearGradient>
          <linearGradient id="ma-cap" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#4CCB88" />
            <stop offset="1" stopColor="#0F7A48" />
          </linearGradient>
        </defs>
        <g transform="rotate(-35 18 18)">
          <rect x="11" y="15.6" width="14" height="4.8" fill="#E4F7EC" />
          <rect x="11" y="18.4" width="14" height="2" fill="#A9D9BE" />
          <rect x="1" y="12.2" width="6" height="11.6" rx="2.6" fill="url(#ma-cap)" />
          <rect x="29" y="12.2" width="6" height="11.6" rx="2.6" fill="url(#ma-cap)" />
          <rect x="5" y="8" width="7.6" height="20" rx="3.4" fill="url(#ma-plate)" />
          <rect x="23.4" y="8" width="7.6" height="20" rx="3.4" fill="url(#ma-plate)" />
          <path d="M7.6 11.8v5.4M26 11.8v5.4" stroke="#fff" strokeOpacity=".65" strokeWidth="1.5" strokeLinecap="round" />
        </g>
      </svg>
    )
  if (kind === 'carbs')
    return (
      <svg viewBox="0 0 36 36" aria-hidden="true">
        <defs>
          <linearGradient id="ma-grain" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#FFE58A" />
            <stop offset="1" stopColor="#F09A12" />
          </linearGradient>
        </defs>
        <path d="M18 12v22" stroke="#C97A12" strokeWidth="2.2" strokeLinecap="round" />
        {GRAINS.map(([x, y, r]) => (
          <g key={`${x}-${y}`} transform={`translate(${x} ${y}) rotate(${r})`}>
            <ellipse rx="3.6" ry="5.4" fill="url(#ma-grain)" />
            <path d="M-1.3 -2.6v2.8" stroke="#fff" strokeOpacity=".65" strokeWidth="1.2" strokeLinecap="round" />
          </g>
        ))}
        <ellipse cx="18" cy="6.4" rx="3.5" ry="5.4" fill="url(#ma-grain)" />
        <path d="M16.8 3.9v2.8" stroke="#fff" strokeOpacity=".65" strokeWidth="1.2" strokeLinecap="round" />
      </svg>
    )
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true">
      <defs>
        <linearGradient id="ma-skin" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5FA83C" />
          <stop offset="1" stopColor="#2C6B22" />
        </linearGradient>
        <linearGradient id="ma-flesh" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C9E86F" />
          <stop offset="1" stopColor="#FBF3A6" />
        </linearGradient>
        <linearGradient id="ma-pit" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#C98247" />
          <stop offset="1" stopColor="#7A4218" />
        </linearGradient>
      </defs>
      <g transform="rotate(18 18 18)">
        <path d="M18 1.500c4.5 0 6.2 4 7.3 8.2 1 3.9 4.2 6.6 4.2 12.300a11.5 11.5 0 0 1-23 0c0-5.7 3.2-8.4 4.2-12.300C11.8 5.5 13.5 1.5 18 1.500z" fill="url(#ma-skin)" />
        <path d="M18 4.300c2.8 0 3.9 3 4.7 6.2 1 4 4 6.5 4 11.400a8.7 8.7 0 0 1-17.4 0c0-4.9 3-7.4 4-11.4.8-3.2 1.9-6.2 4.7-6.200z" fill="url(#ma-flesh)" />
        <circle cx="18" cy="21.8" r="5.2" fill="url(#ma-pit)" />
        <path d="M15.2 20.800c.4-1.2 1.2-1.9 2.3-2.1" stroke="#fff" strokeOpacity=".75" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      </g>
    </svg>
  )
}

function Macro({ label, kind, value, goal }: { label: string; kind: MacroKind; value: number; goal: number }) {
  const left = goal - value
  return (
    <div className={`macro-tile ${kind}`}>
      <MiniRing value={value} max={goal} color={`var(--${kind})`} label="">
        <MacroArt kind={kind} />
      </MiniRing>
      <span className="mt-label">{label}</span>
      <span className={`mt-val${left < 0 ? ' over' : ''}`}>
        {Math.round(Math.abs(left))}g <small>{left >= 0 ? 'left' : 'over'}</small>
      </span>
    </div>
  )
}

/** Home: one line per meal. Tap opens the full diary for the day. */
function MealCard({ date, meal, label, entries }: { date: string; meal: MealSlot; label: string; entries: Entry[] }) {
  const nav = useNav()
  const t = totals(entries)
  const open = () => nav.push(<DiaryDay date={date} focus={meal} />)
  return (
    <section className="meal-card">
      <button className="mc-open" aria-label={`Open ${label} in diary`} onClick={open} />
      <div className="mc-main">
        <div className="mc-head">
          <h3>{label}</h3>
        </div>
        {entries.length ? (
          <>
            <p className="mc-items">
              <span className="mc-first">{entries[0].name}</span>
              {entries.length > 1 && <span className="mc-more">and {entries.length - 1} more</span>}
            </p>
          </>
        ) : (
          <p className="mc-items muted">Nothing yet</p>
        )}
      </div>
      {entries.length > 0 && (
        <span className="mc-kcal">
          {Math.round(t.kcal ?? 0)} <small>cal</small>
        </span>
      )}
      <button
        className="meal-add"
        aria-label={`Add to ${label}`}
        onClick={() => nav.push(<AddFood date={date} meal={meal} />)}
      >
        <Icon name="plus" size={18} />
      </button>
    </section>
  )
}

/** Full diary for one day: every meal, every dish, in order. */
export function DiaryDay({ date: start, focus }: { date: string; focus?: MealSlot }) {
  const [date, setDate] = useState(start)
  const dayKcal = useDayKcal(date)
  const entries = useEntries(date)
  const t = totals(entries)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!focus) return
    const el = ref.current?.querySelector(`[data-meal="${focus}"]`)
    // Wait for the screen to slide in before scrolling within it.
    const id = setTimeout(() => el?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 340)
    return () => clearTimeout(id)
  }, [focus])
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
      <div className="panel-body diary" ref={ref}>
        <DayMini t={t} kcalGoal={dayKcal.goal} />
        <div className="diary-meals">
          {MEAL_SLOTS.map((m) => (
            <MealSection key={m.key} date={date} meal={m.key} label={m.label} entries={entries.filter((e) => e.meal === m.key)} />
          ))}
        </div>
      </div>
    </>
  )
}

/** Opens the iPhone Shortcut that sends today's steps to the sheet; the app re-pulls when you come back. */
async function runStepsShortcut() {
  const name = await getSetting<string>('stepsShortcut', 'Fitlog steps')
  sessionStorage.setItem('stepsSyncAt', String(Date.now()))
  window.location.href = `shortcuts://run-shortcut?name=${encodeURIComponent(name || 'Fitlog steps')}`
}

/** Streak icon: a gold bolt, so the flame belongs to burned calories alone. */
function StreakBolt() {
  return (
    <svg className="streak-icon" viewBox="0 0 24 28" width="20" height="24" aria-hidden="true">
      <defs>
        <linearGradient id="sb-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFE98A" />
          <stop offset="1" stopColor="#FFA412" />
        </linearGradient>
      </defs>
      <path d="M13.8 2.6 4.6 15.2a1.2 1.2 0 0 0 1 1.9h4.9l-1.7 7.7c-.3 1.3 1.3 2.1 2.1 1.1l9.2-12.5a1.2 1.2 0 0 0-1-1.9h-4.8l1.6-7.8c.3-1.3-1.3-2.1-2.1-1.1z" fill="url(#sb-body)" stroke="url(#sb-body)" strokeWidth="1" strokeLinejoin="round" />
      <path d="M12.2 7.2 7.7 13.5" stroke="#fff" strokeOpacity=".75" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  )
}

/** Tapering line, one on each side of a centred heading. CSS mirrors the second one. */
function Flourish() {
  return (
    <svg className="flourish" viewBox="0 0 74 4" width="74" height="4" aria-hidden="true">
      <defs>
        <linearGradient id="fl-line" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="74" y2="0">
          <stop offset="0" stopColor="currentColor" stopOpacity="0" />
          <stop offset="1" stopColor="currentColor" />
        </linearGradient>
      </defs>
      <path d="M0 2 74 1v2z" fill="url(#fl-line)" />
    </svg>
  )
}

/** Illustrated running shoe for the steps tile. */
function Shoe() {
  return (
    <svg viewBox="0 0 36 36" aria-hidden="true">
      <defs>
        <linearGradient id="sh-body" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8BE3FF" />
          <stop offset="1" stopColor="#1586C4" />
        </linearGradient>
      </defs>
      <path d="M3.5 10.5c0-1.800 1.9-2.6 3.3-1.5 2.200 1.7 4.9 1.5 6.7-.6 1-1.200 2.6-1.200 3.6.1l5.4 7c1 1.3 2.4 2.100 4 2.4l3 .6c3 .6 4.5 2.7 4.5 5.5v1H3.5z" fill="url(#sh-body)" />
      <path d="M3.5 17.5c4 .3 7.3 2.200 9.5 7.5H3.5z" fill="#0E6CA3" fillOpacity=".55" />
      <path d="M16.3 14.200l3.200-2.200M19 17.7l3.200-2.200" stroke="#fff" strokeOpacity=".9" strokeWidth="1.7" strokeLinecap="round" />
      <path d="M6 12.6c1.9.9 4 1 5.9.3" stroke="#fff" strokeOpacity=".6" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      <path d="M2.5 24h31.5a1 1 0 0 1 1 1c0 2.3-1.7 4-4 4H6.5a4 4 0 0 1-4-4z" fill="#F1FAFF" />
      <path d="M3 27h31c-.7 1.200-1.800 2-3 2H6.5c-1.6 0-2.9-.8-3.5-2z" fill="#A9D8EE" />
    </svg>
  )
}

function Flame() {
  return (
    <svg viewBox="0 0 24 28" width="20" height="24" aria-hidden="true">
      <defs>
        <linearGradient id="flame-out" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#F2542D" />
          <stop offset="1" stopColor="#FF9A3C" />
        </linearGradient>
        <linearGradient id="flame-in" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#FFB534" />
          <stop offset="1" stopColor="#FFE58A" />
        </linearGradient>
      </defs>
      <path d="M12 1.5c1 4.2 5.5 6.6 7.4 11 2.2 5.2-1.2 13-7.4 13S2.4 20 4.4 14.3c.9-2.6 2.8-3.9 3.3-6.6.9 1.2 1.3 2.6 1.3 4C11.4 9.6 11.5 5.6 12 1.5z" fill="url(#flame-out)" />
      <path d="M12.3 13c2.4 2.3 4.2 4.4 4.2 7.1a4.5 4.5 0 0 1-9 0c0-1.9 1-3.2 2.3-4.2.2 1 .7 1.7 1.4 2.1.1-1.8.4-3.3 1.1-5z" fill="url(#flame-in)" />
      <ellipse cx="9" cy="12" rx="1.2" ry="2.4" fill="#fff" opacity=".35" transform="rotate(20 9 12)" />
    </svg>
  )
}

export function MiniRing({ value, max, color, label, children }: { value: number; max: number; color: string; label: string; children?: ReactNode }) {
  const r = 34
  const c = 2 * Math.PI * r
  const p = max > 0 ? Math.min(1, value / max) : 0
  return (
    <span className="mini-ring">
      <svg viewBox="0 0 76 76" width="76" height="76" aria-hidden="true">
        <circle cx="38" cy="38" r={r} fill="none" stroke="var(--track)" strokeWidth="6" />
        <circle cx="38" cy="38" r={r} fill="none" stroke={color} strokeWidth="6" strokeLinecap="round"
          strokeDasharray={`${p * c} ${c}`} transform="rotate(-90 38 38)" opacity={p > 0 ? 1 : 0} />
      </svg>
      <span className="mini-ring-in">
        {children}
        <em>{label}</em>
      </span>
    </span>
  )
}

function MealSection({ date, meal, label, entries }: { date: string; meal: MealSlot; label: string; entries: Entry[] }) {
  const nav = useNav()
  const [busy, setBusy] = useState(false)
  const t = totals(entries)

  async function copyYesterday() {
    setBusy(true)
    const prev = await db.entries.where('date').equals(shiftDate(date, -1)).filter((e) => !e.deleted && e.meal === meal).toArray()
    if (!prev.length) toast(`No ${label.toLowerCase()} logged yesterday`)
    else {
      for (const e of prev) await save(db.entries, { ...e, id: uid(), date, createdAt: Date.now() })
      toast(`Copied ${prev.length} item${prev.length === 1 ? '' : 's'}`)
    }
    setBusy(false)
  }

  async function remove(e: Entry) {
    await save(db.entries, { ...e, deleted: true })
    toast(`Removed ${e.name}`, { label: 'Undo', run: () => void save(db.entries, { ...e, deleted: false }) })
  }

  return (
    <section className="meal" data-meal={meal}>
      <header className="meal-head">
        <div>
          <h2>{label}</h2>
          {entries.length > 0 && (
            <span className="meal-kcal">
              <b>{Math.round(t.kcal ?? 0)} cal</b>
              <i className="p">P {Math.round(t.protein ?? 0)}g</i>
              <i className="c">C {Math.round(t.carbs ?? 0)}g</i>
              <i className="f">F {Math.round(t.fat ?? 0)}g</i>
            </span>
          )}
        </div>
        <button className="meal-add" aria-label={`Add to ${label}`} onClick={() => nav.push(<AddFood date={date} meal={meal} />)}>
          <Icon name="plus" size={20} />
        </button>
      </header>
      {entries.map((e) => {
        const n = entryTotal(e)
        return (
          <SwipeRow key={e.id} onClick={() => nav.push(<EntryEditor entry={e} />, { sheet: true })} onDelete={() => void remove(e)}>
            <div className="row-main">
              <div className="row-title">{e.name}</div>
              <div className="row-sub">
                {[e.unit === "g" ? `${fmt(e.amount)}g` : /^1 /.test(e.unit) ? `${fmt(e.amount)} ${e.unit.slice(2)}` : `${fmt(e.amount)} × ${e.unit}`, e.sub].filter(Boolean).join(", ")}
              </div>
            </div>
            <div className="row-side">
              <div className="row-kcal">{fmt(n.kcal)} cal</div>
            </div>
          </SwipeRow>
        )
      })}
      {entries.length === 0 ? (
        <SwipeAction label={`Copy yesterday's ${label.toLowerCase()}`} onAction={() => !busy && void copyYesterday()}>
          <p className="meal-empty">Swipe right to copy yesterday</p>
        </SwipeAction>
      ) : null}
    </section>
  )
}


/** Day summary: calorie ring plus protein, carbs and fats values. Used on Diary and Nutrients. */
export function DayMini({ t, kcalGoal }: { t: Partial<Record<string, number>>; kcalGoal: number }) {
  return (
    <div className="day-mini">
      <div className="dm-cal">
        <MiniRing value={t.kcal ?? 0} max={kcalGoal} color="var(--primary)" label="cal">
          <b>{Math.round(t.kcal ?? 0).toLocaleString()}</b>
        </MiniRing>
      </div>
      {(
        [
          ['Protein', t.protein, 'var(--protein)'],
          ['Carbs', t.carbs, 'var(--carbs)'],
          ['Fats', t.fat, 'var(--fat)'],
        ] as const
      ).map(([k, v, color]) => (
        <div key={k} className="dm-macro">
          <span style={{ color }}>
            <b>{Math.round(v ?? 0).toLocaleString()}</b>
            <small>g</small>
          </span>
          <em>{k}</em>
        </div>
      ))}
    </div>
  )
}
