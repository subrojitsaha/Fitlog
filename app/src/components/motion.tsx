import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'

/** The curve everything moves on. Matches --glide in theme.css. */
const GLIDE = 'cubic-bezier(0.32, 0.72, 0, 1)'
/** One tab, day or month to the next. */
const SLIDE = 400
/** A row opening up in a list, or closing. */
const ROW = 300

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

interface Pane {
  id: string
  order: number | string
  node: ReactNode
  /** Which side it left to: 1 when the new content came from the right. */
  left?: 1 | -1
}

/**
 * Shows one of several contents and slides between them: both move together, towards the side of the one picked.
 * A tap halfway turns them round from where they are.
 * `fit` also eases the height, for when something sits above or below. `scrolled` is how far the page was
 * scrolled before the change, so the old content leaves from where it was seen.
 */
export function Swap({ id, order, children, className = '', fit, scrolled }: { id: string; order: number | string; children: ReactNode; className?: string; fit?: boolean; scrolled?: RefObject<number> }) {
  const box = useRef<HTMLDivElement>(null)
  const els = useRef(new Map<string, HTMLDivElement>())
  const height = useRef(0)
  const node = useRef(children)
  const [now, setNow] = useState({ id, order })
  const [gone, setGone] = useState<Pane[]>([])
  if (now.id !== id) {
    const left = order > now.order ? 1 : -1
    setNow({ id, order })
    setGone([...gone.filter((p) => p.id !== id && p.id !== now.id), { ...now, node: node.current, left }])
  }
  useLayoutEffect(() => {
    node.current = children
  })

  const before = useRef(id)
  useLayoutEffect(() => {
    const el = els.current.get(id)
    const wrap = box.current
    if (before.current === id || !el || !wrap) return
    before.current = id
    const from = gone.at(-1)
    if (still() || !from) return setGone([])
    const move = `transform ${SLIDE}ms ${GLIDE}`
    const away = (dir: number) => `translateX(calc(${dir * 100}% + ${dir * 16}px))`
    // Content that was still leaving comes back from where it is; new content starts at the side.
    if (!el.style.transform) {
      el.style.transition = 'none'
      el.style.transform = away(from.left!)
      el.getBoundingClientRect()
    }
    el.style.transition = move
    el.style.transform = 'translateX(0)'
    for (const p of gone) {
      const old = els.current.get(p.id)
      if (!old) continue
      if (!old.style.transform) old.style.transform = 'translateX(0)'
      if (scrolled && p === from) old.style.top = `${window.scrollY - scrolled.current}px`
      old.getBoundingClientRect()
      old.style.transition = move
      old.style.transform = away(-p.left!)
    }
    el.style.top = ''
    if (fit) {
      wrap.style.transition = 'none'
      wrap.style.height = ''
      const to = wrap.offsetHeight
      wrap.style.height = `${height.current}px`
      wrap.getBoundingClientRect()
      wrap.style.transition = `height ${SLIDE}ms ${GLIDE}`
      wrap.style.height = `${to}px`
    }
    const rest = window.setTimeout(() => {
      el.removeAttribute('style')
      wrap.removeAttribute('style')
      setGone([])
    }, SLIDE + 20)
    return () => {
      // Interrupted: remember the height it had reached.
      height.current = wrap.offsetHeight
      window.clearTimeout(rest)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  // Before any change is drawn, `height` holds what was last on screen.
  useLayoutEffect(() => {
    if (fit && !gone.length && box.current) height.current = box.current.offsetHeight
  })

  const panes: Pane[] = [...gone, { id, order, node: children }]
  return (
    <div ref={box} className={`swap ${className}`}>
      {panes.map((p) => (
        <div
          key={p.id}
          ref={(el) => {
            if (el) els.current.set(p.id, el)
            else els.current.delete(p.id)
          }}
          className={`swap-pane${p.left ? ' gone' : ''}`}
          inert={!!p.left}
        >
          {p.node}
        </div>
      ))}
    </div>
  )
}

/**
 * Opens and closes its content by height. While closing it keeps showing what it had, so the content may be gone already.
 * `gap` is the space the parent puts between its children: a closed fold gives it back.
 */
export function Fold({ open, gap = 0, children }: { open: boolean; gap?: number; children: ReactNode }) {
  const kept = useRef(children)
  if (open) kept.current = children
  return (
    <div className={`fold${open ? ' open' : ''}`} style={gap ? { marginTop: open ? 0 : -gap } : undefined} inert={!open}>
      <div>{kept.current}</div>
    </div>
  )
}

/** A whole number that counts to its new value instead of jumping. */
export function Num({ value }: { value: number }) {
  const to = Math.round(value)
  const [shown, setShown] = useState(to)
  const at = useRef(to)
  useEffect(() => {
    const from = at.current
    if (from === to) return
    const start = performance.now()
    let raf = 0
    const tick = (t: number) => {
      const p = still() ? 1 : Math.min(1, Math.max(0, t - start) / 380)
      at.current = Math.round(from + (to - from) * (1 - (1 - p) ** 3))
      setShown(at.current)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [to])
  return <>{shown}</>
}

/** When each list appeared. Rows that come in with it are just there; rows that come later open up. */
const lists = new WeakMap<Element, number>()
export const watchList = (el: Element | null) => {
  if (el && !lists.has(el)) lists.set(el, performance.now())
}

function rowFrames(el: HTMLElement) {
  return [
    { height: '0px', opacity: 0, overflow: 'clip' },
    { height: `${el.offsetHeight}px`, opacity: 1, overflow: 'clip' },
  ]
}

/** For a row in a list given to `watchList`. */
export function useRowGrow(ref: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const el = ref.current
    const since = el?.parentElement && lists.get(el.parentElement)
    if (el && since && performance.now() - since > 400 && !still()) el.animate(rowFrames(el), { duration: ROW, easing: GLIDE })
  }, [ref])
}

/** Closes a row, then runs `done`, which takes it out of the list. */
export function closeRow(el: HTMLElement | null, done: () => void) {
  if (!el || still()) return done()
  const a = el.animate(rowFrames(el).reverse(), { duration: ROW, easing: GLIDE, fill: 'forwards' })
  a.onfinish = () => {
    done()
    // If the row turns out to stay, it must not stay shut.
    window.setTimeout(() => a.cancel(), 600)
  }
}
