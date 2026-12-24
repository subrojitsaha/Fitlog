import { useEffect, useLayoutEffect, type RefObject } from 'react'

/** How far from the left edge a swipe back can start. Rows with their own swipe begin further in. */
const EDGE = 36
/** How far left a page rests while another lies on it, in percent. Matches theme.css. */
const REST = 22

/**
 * The sky is fixed to the screen, but a page that slides sideways carries its fixed children along with its scroll.
 * Push the sky down by the scrolled distance so it stays where it was.
 */
function holdSky(panel: HTMLElement, hold: boolean) {
  const sky = panel.querySelector<HTMLElement>(':scope > .sky-glow')
  if (sky) sky.style.top = hold ? `${panel.scrollTop}px` : ''
}

/** What lies under a page and moves along with it: the shade, and the parts of the page below that aren't its sky. */
function below(panel: HTMLElement) {
  const shade = panel.previousElementSibling as HTMLElement | null
  const prev = shade?.previousElementSibling
  const parts = prev?.matches('.app.under')
    ? [...prev.querySelectorAll<HTMLElement>(':scope > .tab-content, :scope > .dock')]
    : prev?.matches('.panel.under')
      ? ([...prev.children] as HTMLElement[]).filter((e) => !e.classList.contains('sky-glow'))
      : []
  return { shade, parts }
}

/** Swipe in from the left edge to go back, like any iPhone app. The page follows the finger. */
export function useSwipeBack(ref: RefObject<HTMLDivElement | null>, closing?: boolean) {
  // Pages can open scrolled to a meal, so the sky needs holding on the way in too.
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    holdSky(el, true)
    const done = (e: AnimationEvent) => {
      if (e.target === el && !el.classList.contains('closing')) holdSky(el, false)
    }
    el.addEventListener('animationend', done)
    return () => el.removeEventListener('animationend', done)
  }, [ref])

  useLayoutEffect(() => {
    if (closing && ref.current) holdSky(ref.current, true)
  }, [closing, ref])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    let g: { id: number; x: number; y: number; dx: number; lastX: number; lastT: number; speed: number; on: boolean } | null = null
    let settling = 0
    let under: ReturnType<typeof below> = { shade: null, parts: [] }

    const find = (list: TouchList) => [...list].find((t) => t.identifier === g?.id)
    const slide = (x: number, anim: boolean) => {
      el.style.transition = anim ? 'transform .34s cubic-bezier(.32,.72,0,1)' : 'none'
      el.style.transform = `translateX(${x}px)`
      const left = 1 - x / el.clientWidth
      if (under.shade) {
        under.shade.style.transition = anim ? 'opacity .34s' : 'none'
        under.shade.style.opacity = String(left)
      }
      for (const part of under.parts) {
        part.style.transition = anim ? '' : 'none'
        part.style.transform = anim ? '' : `translateX(${-REST * left}%)`
      }
    }
    // Leaves no transform behind: one would keep unfixing the page's fixed parts.
    const rest = () => {
      el.classList.remove('swiping')
      el.style.transition = el.style.transform = ''
      if (under.shade) under.shade.style.transition = under.shade.style.opacity = ''
      holdSky(el, false)
    }
    const settleBack = () => {
      slide(0, true)
      settling = window.setTimeout(rest, 350)
    }

    const start = (e: TouchEvent) => {
      if (g) {
        // A second finger cancels the swipe.
        if (g.on) settleBack()
        g = null
        return
      }
      const t = e.touches[0]
      if (e.touches.length > 1 || t.clientX > EDGE || el.classList.contains('closing')) return
      // The row under the finger must not start its own swipe. Taps still arrive as clicks.
      e.stopPropagation()
      g = { id: t.identifier, x: t.clientX, y: t.clientY, dx: 0, lastX: t.clientX, lastT: e.timeStamp, speed: 0, on: false }
    }
    const move = (e: TouchEvent) => {
      const t = g && find(e.touches)
      if (!g || !t) return
      const dx = t.clientX - g.x
      const dy = t.clientY - g.y
      if (!g.on) {
        if (Math.abs(dx) + Math.abs(dy) < 8) return
        if (dx <= Math.abs(dy)) {
          g = null
          return
        }
        g.on = true
        under = below(el)
        window.clearTimeout(settling)
        if (el.contains(document.activeElement)) (document.activeElement as HTMLElement).blur()
        holdSky(el, true)
        el.classList.add('swiping')
      }
      if (e.cancelable) e.preventDefault()
      const dt = e.timeStamp - g.lastT
      if (dt > 0) g.speed = (t.clientX - g.lastX) / dt
      g.lastX = t.clientX
      g.lastT = e.timeStamp
      g.dx = Math.max(0, dx)
      slide(g.dx, false)
    }
    const end = (e: TouchEvent) => {
      if (!g || find(e.touches)) return
      const { on, dx, lastT } = g
      const speed = e.timeStamp - lastT > 80 ? 0 : g.speed
      g = null
      if (!on) return
      const far = dx > el.clientWidth * 0.4 && speed > -0.2
      if (e.type === 'touchcancel' || !(far || (dx > 24 && speed > 0.4))) return settleBack()
      // Same as tapping the back button, so a page with its own back step keeps it. Closing carries on from where the finger let go.
      el.querySelector<HTMLElement>('.panel-header .back-btn')?.click()
      requestAnimationFrame(() => {
        if (!el.classList.contains('closing')) return settleBack()
        // The page below finishes its slide back by itself once these are gone.
        for (const part of under.parts) part.style.transition = part.style.transform = ''
      })
    }

    el.addEventListener('touchstart', start, { capture: true, passive: true })
    el.addEventListener('touchmove', move, { passive: false })
    el.addEventListener('touchend', end)
    el.addEventListener('touchcancel', end)
    return () => {
      window.clearTimeout(settling)
      el.removeEventListener('touchstart', start, { capture: true })
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', end)
      el.removeEventListener('touchcancel', end)
    }
  }, [ref])
}
