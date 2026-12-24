import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { friendlyDate, shiftDate } from '../lib/dates'
import { useSwipeBack } from './useSwipeBack'

// ---------- Navigation: a stack of full-screen panels and bottom sheets ----------

interface NavApi {
  push: (node: ReactNode, opts?: { sheet?: boolean; sky?: boolean }) => void
  pop: () => void
  popAll: () => void
}
export const NavContext = createContext<NavApi>({ push: () => {}, pop: () => {}, popAll: () => {} })
export const useNav = () => useContext(NavContext)

export interface StackItem {
  key: number
  node: ReactNode
  sheet?: boolean
  /** The page has the purple sky, so the status bar matches it. */
  sky?: boolean
  closing?: boolean
}

/** How long a page or sheet takes to leave. Matches --leave in theme.css. */
const LEAVE = 340

export function useNavStack() {
  const [stack, setStack] = useState<StackItem[]>([])
  const seq = useRef(0)
  const clean = () => setStack((s) => s.filter((p) => !p.closing))
  const api: NavApi = {
    push: (node, opts) => setStack((s) => [...s, { key: ++seq.current, node, sheet: opts?.sheet, sky: opts?.sky }]),
    pop: () => {
      // A second tap while the page is still sliding away must not close the one below it too.
      setStack((s) => (s.at(-1)?.closing ? s : s.map((p, i) => (i === s.length - 1 ? { ...p, closing: true } : p))))
      setTimeout(clean, LEAVE)
    },
    popAll: () => {
      setStack((s) => s.map((p) => ({ ...p, closing: true })))
      setTimeout(clean, LEAVE)
    },
  }
  return { stack, api }
}

/** `under`: another page lies on top, so this one rests a little to the left, ready to slide back. */
export function Panel({ children, closing, under }: { children: ReactNode; closing?: boolean; under?: boolean }) {
  useScrollLock()
  const ref = useRef<HTMLDivElement>(null)
  useSwipeBack(ref, closing)
  return (
    <>
      <div className={`panel-shade${closing ? ' closing' : ''}`} aria-hidden="true" />
      <div ref={ref} className={`panel${closing ? ' closing' : ''}${under ? ' under' : ''}`}>
        {children}
      </div>
    </>
  )
}

let locks = 0
let lockedY = 0
/** Freeze the page behind a sheet. iOS ignores overflow:hidden on body, so pin it in place instead. */
function useScrollLock() {
  useEffect(() => {
    if (locks++ === 0) {
      lockedY = window.scrollY
      const b = document.body.style
      b.position = 'fixed'
      b.top = `-${lockedY}px`
      b.left = '0'
      b.right = '0'
    }
    return () => {
      if (--locks === 0) {
        const b = document.body.style
        b.position = ''
        b.top = ''
        b.left = ''
        b.right = ''
        window.scrollTo(0, lockedY)
      }
    }
  }, [])
}

/** Bottom sheet. Drag the handle (or the top of the sheet) down to close. */
export function Sheet({ children, closing }: { children: ReactNode; closing?: boolean }) {
  const nav = useNav()
  useScrollLock()
  const ref = useRef<HTMLDivElement>(null)
  const drag = useRef<{ y: number; dy: number } | null>(null)
  const onDown = (e: React.PointerEvent) => {
    drag.current = { y: e.clientY, dy: 0 }
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  }
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || !ref.current) return
    drag.current.dy = Math.max(0, e.clientY - drag.current.y)
    ref.current.style.transition = 'none'
    ref.current.style.transform = `translateY(${drag.current.dy}px)`
  }
  const onUp = () => {
    if (!drag.current || !ref.current) return
    const { dy } = drag.current
    drag.current = null
    // Leaving carries on from where the finger let go.
    if (dy > 90) return nav.pop()
    ref.current.style.transition = ''
    ref.current.style.transform = ''
  }
  return (
    <div className={`sheet-wrap${closing ? ' closing' : ''}`}>
      <div className="sheet-scrim" onClick={nav.pop} />
      <div className="sheet" ref={ref} role="dialog" aria-modal>
        <div className="sheet-grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          <span />
        </div>
        {children}
      </div>
    </div>
  )
}

export function PanelHeader({ title, onBack, right, backLabel = 'Back' }: { title: ReactNode; onBack?: () => void; right?: ReactNode; backLabel?: string }) {
  const nav = useNav()
  return (
    <header className="panel-header">
      <button className="back-btn" onClick={onBack ?? nav.pop} aria-label={backLabel}>
        <Icon name="chevron-left" size={24} />
      </button>
      <h1>{title}</h1>
      <div className="panel-header-right">{right}</div>
    </header>
  )
}

/** The day a page shows, and which way its content should slide in after a change. */
export function useDay(start: string) {
  const [day, setDay] = useState({ date: start, slide: '' })
  const setDate = (date: string) => setDay((d) => ({ date, slide: date > d.date ? ' day-next' : ' day-prev' }))
  return { ...day, setDate }
}

/** Header for pages that show one day: the date is centred on the same line as every other title, with an arrow on each side. */
export function DayHeader({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const nav = useNav()
  return (
    <header className="panel-header day-header">
      <button className="back-btn" onClick={nav.pop} aria-label="Back">
        <Icon name="chevron-left" size={24} />
      </button>
      <div className="day-switch">
        <button aria-label="Previous day" onClick={() => setDate(shiftDate(date, -1))}>
          <Icon name="chevron-left" size={20} />
        </button>
        <h1>{friendlyDate(date)}</h1>
        <button aria-label="Next day" onClick={() => setDate(shiftDate(date, 1))}>
          <Icon name="chevron-right" size={20} />
        </button>
      </div>
    </header>
  )
}

/** Animate a number towards its new value, so changes read as changes. */
export function useCountUp(target: number, ms = 450): number {
  const [v, setV] = useState(target)
  const from = useRef(target)
  useEffect(() => {
    const start = performance.now()
    const a = from.current
    if (a === target || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = target
      setV(target)
      return
    }
    let raf = 0
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms)
      const e = 1 - Math.pow(1 - k, 3)
      const cur = a + (target - a) * e
      from.current = cur
      setV(cur)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [target, ms])
  return v
}

const SWIPE_W = 88

/**
 * Moves a swipe row by x and uncovers the action behind it: on the left for x > 0, on the right for x < 0.
 * At rest it leaves no style on the row: iOS sometimes draws those layers half-finished while the page
 * scrolls, which showed as stray bars and cut-off text.
 */
function slideFace(face: HTMLDivElement | null, x: number, dir: 1 | -1, anim: boolean) {
  if (!face) return
  const box = face.parentElement as HTMLElement
  const behind = face.previousElementSibling as HTMLElement
  const ease = '.25s cubic-bezier(.2,.8,.2,1)'
  const shown = Math.abs(x)
  const width = Math.max(SWIPE_W, shown)
  const cut = Math.min(width, width - shown + 12)
  window.clearTimeout(Number(box.dataset.rest))
  box.classList.add('moving')
  face.style.transition = anim ? `transform ${ease}` : 'none'
  face.style.transform = `translateX(${x}px)`
  behind.style.transition = anim ? `clip-path ${ease}, width ${ease}` : 'none'
  behind.style.width = `${width}px`
  behind.style.clipPath = dir > 0 ? `inset(8px ${cut}px 8px 0px round 16px)` : `inset(8px 0px 8px ${cut}px round 16px)`
  if (x !== 0) return
  const rest = () => {
    box.classList.remove('moving')
    for (const el of [face, behind]) el.removeAttribute('style')
  }
  if (anim) box.dataset.rest = String(window.setTimeout(rest, 270))
  else rest()
}

/** The row that is open now, so touching another one closes it. */
let openRow: { close: () => void } | null = null

/**
 * The gesture both swipe rows share: a short swipe leaves the action open to tap, a swipe back or a tap closes it.
 * With `onFull`, a long swipe runs the action straight away.
 */
function useSwipe(dir: 1 | -1, onFull?: () => void) {
  const ref = useRef<HTMLDivElement>(null)
  const st = useRef<{ x: number; y: number; base: number; d: number; locked?: 'x' | 'y' } | null>(null)
  const me = useRef({ close: () => {} })
  const [open, setOpen] = useState(false)
  const [armed, setArmed] = useState(false)
  const FULL = SWIPE_W * 1.9
  const max = onFull ? SWIPE_W * 2.4 : SWIPE_W * 1.6
  const move = (d: number, anim: boolean) => slideFace(ref.current, d * dir, dir, anim)
  const settle = (o: boolean) => {
    setOpen(o)
    setArmed(false)
    move(o ? SWIPE_W : 0, true)
    if (o) openRow = me.current
    else if (openRow === me.current) openRow = null
  }
  me.current.close = () => settle(false)
  useEffect(() => {
    const own = me.current
    return () => {
      if (openRow === own) openRow = null
    }
  }, [])
  const end = (cancelled: boolean) => {
    const s = st.current
    st.current = null
    if (!s || s.locked !== 'x') return
    if (!cancelled && onFull && s.d > FULL) {
      settle(false)
      onFull()
    } else settle(cancelled ? open : s.d > SWIPE_W / 2)
  }
  const face = {
    ref,
    className: 'swipe-face',
    onTouchStart: (e: React.TouchEvent) => {
      if (openRow && openRow !== me.current) openRow.close()
      const base = open ? SWIPE_W : 0
      st.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, base, d: base }
    },
    onTouchMove: (e: React.TouchEvent) => {
      const s = st.current
      if (!s) return
      const dx = e.touches[0].clientX - s.x
      const dy = e.touches[0].clientY - s.y
      if (!s.locked && Math.abs(dx) + Math.abs(dy) > 8) s.locked = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (s.locked !== 'x') return
      s.d = Math.max(0, Math.min(max, s.base + dx * dir))
      move(s.d, false)
      if (onFull) setArmed(s.d > FULL)
    },
    onTouchEnd: () => end(false),
    onTouchCancel: () => end(true),
  }
  return { open, armed, settle, face }
}

/** An empty meal: swipe right (or tap) to uncover a copy button, the mirror of swiping a food left to delete it. */
export function SwipeAction({ children, label, onAction }: { children: ReactNode; label: string; onAction: () => void }) {
  const { open, armed, settle, face } = useSwipe(1, onAction)
  return (
    <div className={`swipe swipe-act${armed ? ' armed' : ''}`}>
      <button
        className="swipe-go"
        aria-label={label}
        tabIndex={open ? 0 : -1}
        onClick={() => {
          settle(false)
          onAction()
        }}
      >
        <Icon name="copy" size={18} /> Copy
      </button>
      <div {...face}>
        <button className="meal-empty" aria-expanded={open} onClick={() => settle(!open)}>
          {children}
        </button>
      </div>
    </div>
  )
}

/** Row that reveals a delete action when swiped left. */
export function SwipeRow({ children, onDelete, onClick }: { children: ReactNode; onDelete: () => void; onClick: () => void }) {
  const { open, settle, face } = useSwipe(-1)
  return (
    <div className="swipe">
      <button className="swipe-del" onClick={onDelete} tabIndex={open ? 0 : -1}>
        <Icon name="trash" size={18} /> Delete
      </button>
      <div {...face}>
        <button className="row" onClick={() => (open ? settle(false) : onClick())}>
          {children}
        </button>
      </div>
    </div>
  )
}

// ---------- Icons (hand-drawn, 24px grid): thick round lines, soft corners, a light fill inside closed shapes ----------

const PATHS: Record<string, string> = {
  'chevron-left': 'M14.6 5.8l-4.9 5.1a1.6 1.6 0 0 0 0 2.2l4.9 5.1',
  'chevron-right': 'M9.4 5.8l4.9 5.1a1.6 1.6 0 0 1 0 2.2l-4.9 5.1',
  plus: 'M12 5.5v13M5.5 12h13',
  minus: 'M5.5 12h13',
  close: 'M7 7l10 10M17 7L7 17',
  search: 'M11 4.2a6.8 6.8 0 1 1 0 13.6 6.8 6.8 0 0 1 0-13.6zM16.2 16.2l3.6 3.6',
  camera: 'M3.5 10.8a3.3 3.3 0 0 1 3.3-3.3h.4c.7 0 1.3-.3 1.7-.9l.3-.5A2.3 2.3 0 0 1 11.1 5h1.8a2.3 2.3 0 0 1 1.9 1.1l.3.5c.4.6 1 .9 1.7.9h.4a3.3 3.3 0 0 1 3.3 3.3v4.9a3.3 3.3 0 0 1-3.3 3.3H6.8a3.3 3.3 0 0 1-3.3-3.3zM12 10.2a2.9 2.9 0 1 1 0 5.8 2.9 2.9 0 0 1 0-5.8z',
  home: 'M4 11.3c0-1 .4-1.9 1.2-2.5l4.9-4a3 3 0 0 1 3.8 0l4.9 4c.8.6 1.2 1.5 1.2 2.5v5.4a3.8 3.8 0 0 1-3.8 3.8H7.8A3.8 3.8 0 0 1 4 16.7zM9.6 16.2h4.8',
  gear: 'M12.0 2.8L12.6 2.9L13.2 3.2L13.6 4.2L13.9 5.1L14.2 5.5L14.6 5.7L15.1 5.8L15.6 5.8L16.4 5.3L17.4 5.0L18.0 5.2L18.5 5.5L18.8 6.0L19.0 6.6L18.7 7.6L18.2 8.4L18.2 8.9L18.3 9.4L18.5 9.8L18.9 10.1L19.8 10.4L20.8 10.8L21.1 11.4L21.1 12.0L21.1 12.6L20.8 13.2L19.8 13.6L18.9 13.9L18.5 14.2L18.3 14.6L18.2 15.1L18.2 15.6L18.7 16.4L19.0 17.4L18.8 18.0L18.5 18.5L18.0 18.8L17.4 19.0L16.4 18.7L15.6 18.2L15.1 18.2L14.6 18.3L14.2 18.5L13.9 18.9L13.6 19.8L13.2 20.8L12.6 21.1L12.0 21.1L11.4 21.1L10.8 20.8L10.4 19.8L10.1 18.9L9.8 18.5L9.4 18.3L8.9 18.2L8.4 18.2L7.6 18.7L6.6 19.0L6.0 18.8L5.5 18.5L5.2 18.0L5.0 17.4L5.3 16.4L5.8 15.6L5.8 15.1L5.7 14.6L5.5 14.2L5.1 13.9L4.2 13.6L3.2 13.2L2.9 12.6L2.8 12.0L2.9 11.4L3.2 10.8L4.2 10.4L5.1 10.1L5.5 9.8L5.7 9.4L5.8 8.9L5.8 8.4L5.3 7.6L5.0 6.6L5.2 6.0L5.5 5.5L6.0 5.2L6.6 5.0L7.6 5.3L8.4 5.8L8.9 5.8L9.4 5.7L9.8 5.5L10.1 5.1L10.4 4.2L10.8 3.2L11.4 2.9zM12 9.2a2.8 2.8 0 1 1 0 5.6 2.8 2.8 0 0 1 0-5.6z',
  trash: 'M4.8 7.2h14.4M9 7V6.2A2.2 2.2 0 0 1 11.2 4h1.6A2.2 2.2 0 0 1 15 6.2V7M6.4 7.2l.6 10a3.2 3.2 0 0 0 3.2 3h3.6a3.2 3.2 0 0 0 3.2-3l.6-10M10.4 11.6v4M13.6 11.6v4',
  edit: 'M5 16.1L15 6.1a2.7 2.7 0 0 1 3.9 3.9l-10 10c-.3.3-.6.4-1 .4H5.7a1.2 1.2 0 0 1-1.2-1.2v-2.1c0-.4.2-.7.5-1zM13.4 7.8l3.8 3.8',
  check: 'M5.3 12.8l3.6 3.6a1.3 1.3 0 0 0 1.9 0l7.9-8.6',
  copy: 'M12.2 8.8h4.6a3.4 3.4 0 0 1 3.4 3.4v4.6a3.4 3.4 0 0 1-3.4 3.4h-4.6a3.4 3.4 0 0 1-3.4-3.4v-4.6a3.4 3.4 0 0 1 3.4-3.4zM5.6 15A3.2 3.2 0 0 1 3.8 12V7.2a3.4 3.4 0 0 1 3.4-3.4H12a3.2 3.2 0 0 1 3 1.8',
  sync: 'M19.6 9.6A8 8 0 0 0 5.3 7.7M4.6 4.2v3.2c0 .5.4.9.9.9h3.2M4.4 14.4a8 8 0 0 0 14.3 1.9M19.4 19.8v-3.2c0-.5-.4-.9-.9-.9h-3.2',
  bowl: 'M5 11h14c1 0 1.8.9 1.6 1.9a8.8 8.8 0 0 1-17.2 0C3.2 11.9 4 11 5 11zM9 7.6c-1-1.3 1-2.4 0-3.8M14 7.6c-1-1.3 1-2.4 0-3.8',
  'chevron-down': 'M5.8 9.4l5.1 4.9a1.6 1.6 0 0 0 2.2 0l5.1-4.9',
  bookmark: 'M6.2 7.4A3.4 3.4 0 0 1 9.6 4h4.8a3.4 3.4 0 0 1 3.4 3.4v11.2c0 1-1.1 1.6-1.9 1l-3.1-2.2a1.4 1.4 0 0 0-1.6 0l-3.1 2.2c-.8.6-1.9 0-1.9-1z',
  leaf: 'M5.2 18.8c-1.3-7 2.6-13.5 12.5-14.3a1.7 1.7 0 0 1 1.8 1.8c-.8 9.9-7.3 13.8-14.3 12.5zM5.2 18.8l7.3-7.3',
}

/** The body of each closed shape, tinted so the icon reads as a soft object rather than a wire. */
const FILLED: Record<string, string> = Object.fromEntries(
  ['home', 'gear', 'bowl', 'search', 'camera', 'bookmark', 'leaf', 'edit', 'copy'].map((k) => [k, PATHS[k].slice(0, PATHS[k].indexOf('z') + 1)]),
)
FILLED.trash = 'M6.4 7.2l.6 10a3.2 3.2 0 0 0 3.2 3h3.6a3.2 3.2 0 0 0 3.2-3l.6-10z'

export function Icon({ name, size = 20 }: { name: keyof typeof PATHS | string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.3} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {FILLED[name] && <path d={FILLED[name]} fill="currentColor" stroke="none" opacity={0.22} />}
      <path d={PATHS[name]} />
    </svg>
  )
}

// ---------- Data viz ----------

export function Bar({ value, max, color, limit }: { value: number; max: number; color: string; limit?: boolean }) {
  const pct = max > 0 ? Math.min(value / max, 1) : 0
  const over = limit && value > max
  return (
    <div className="bar">
      <div className="bar-fill" style={{ width: `${pct * 100}%`, background: over ? 'var(--over)' : color }} />
    </div>
  )
}

// ---------- Inputs ----------

export function NumberInput({ value, onChange, placeholder, autoFocus, step = 'any', className, label }: { label?: string; value: number | undefined; onChange: (v: number | undefined) => void; placeholder?: string; autoFocus?: boolean; step?: string; className?: string }) {
  const [text, setText] = useState(value == null ? '' : String(round(value)))
  const last = useRef(value)
  useEffect(() => {
    // Scaling a value there and back leaves tiny differences; those must not rewrite what is being typed.
    if (value !== last.current && !(value != null && last.current != null && Math.abs(value - last.current) < 1e-6)) {
      setText(value == null ? '' : String(round(value)))
      last.current = value
    }
  }, [value])
  return (
    <input
      className={className ?? 'input'}
      aria-label={label}
      type="text"
      inputMode="decimal"
      step={step}
      value={text}
      placeholder={placeholder}
      autoFocus={autoFocus}
      onFocus={(e) => e.currentTarget.select()}
      onChange={(e) => {
        const t = e.target.value.replace(',', '.')
        setText(t)
        const v = t.trim() === '' ? undefined : Number(t)
        if (v === undefined || Number.isFinite(v)) {
          last.current = v
          onChange(v)
        }
      }}
    />
  )
}

function round(v: number) {
  return Math.round(v * 100) / 100
}

export function Segmented<T extends string>({ options, value, onChange }: { options: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="segmented" role="tablist">
      {options.map((o) => (
        <button key={o.key} role="tab" aria-selected={o.key === value} className={o.key === value ? 'on' : ''} onClick={() => onChange(o.key)}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Empty({ icon, title, body, action }: { icon: string; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon">
        <Icon name={icon} size={26} />
      </div>
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {action}
    </div>
  )
}

// ---------- Toast ----------

type ToastMsg = { text: string; action?: { label: string; run: () => void } }
let toastFn: ((m: ToastMsg) => void) | null = null
export function toast(text: string, action?: ToastMsg['action']) {
  toastFn?.({ text, action })
}
export function ToastHost() {
  const [msg, setMsg] = useState<ToastMsg | null>(null)
  const t = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => {
    toastFn = (m) => {
      setMsg(m)
      clearTimeout(t.current)
      t.current = setTimeout(() => setMsg(null), m.action ? 4000 : 2200)
    }
    return () => {
      toastFn = null
    }
  }, [])
  if (!msg) return null
  return (
    <div className="toast" role="status">
      <span>{msg.text}</span>
      {msg.action && (
        <button
          onClick={() => {
            msg.action!.run()
            setMsg(null)
          }}
        >
          {msg.action.label}
        </button>
      )}
    </div>
  )
}
