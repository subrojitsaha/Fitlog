import type { ReactNode } from 'react'

/**
 * Icons on a 24px grid: one thin round line, straight sides, small corners, arrows that come to a point.
 * Each is split into parts, so a tap can move the part that means something:
 * a door opens, steam rises, a slider slides. The movements are in theme.css under "Icon taps".
 */
const p = (d: string, part?: string) => <path d={d} className={part} />

const HOUSE = 'M4 10.9c0-.8.35-1.5.95-2l5.6-4.7a2.25 2.25 0 0 1 2.9 0l5.6 4.7c.6.5.95 1.2.95 2V18a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 18z'
const DOOR = 'M9.25 20.5v-5a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1v5'
const BOWL = 'M3.5 12a1 1 0 0 1 1-1h15a1 1 0 0 1 1 1c0 3.3-1.8 6.2-4.5 7.8-.7.4-1.4.7-2.2.7h-3.6c-.8 0-1.5-.3-2.2-.7A9 9 0 0 1 3.5 12z'

const ICONS: Record<string, ReactNode> = {
  home: (
    <>
      <g className="i-house">
        <path d={`${HOUSE}${DOOR}z`} fillRule="evenodd" className="i-fill" />
        {p(HOUSE)}
        <rect x="9.25" y="14.5" width="5.5" height="6" className="i-fill i-leaf" />
      </g>
      {p(DOOR, 'i-door')}
    </>
  ),
  bowl: (
    <>
      {p('M9.25 7.5c-.9-1.35.9-2.4 0-4', 'i-steam')}
      {p('M14.75 7.5c-.9-1.35.9-2.4 0-4', 'i-steam i-late')}
      <g className="i-bowl">
        {p(BOWL, 'i-fill')}
        {p(BOWL)}
      </g>
    </>
  ),
  dish: (
    <>
      <g className="i-dome">
        <circle cx="12" cy="6" r="1.5" />
        {p('M4 16.5v-1a8 8 0 0 1 16 0v1z')}
      </g>
      {p('M2.75 20h18.5')}
    </>
  ),
  sliders: (
    <>
      {p('M3.75 8h7.75', 'i-l1')}
      {p('M16.5 8h3.75', 'i-r1')}
      <g className="i-k1">
        <circle cx="14" cy="8" r="2.5" className="i-fill" />
        <circle cx="14" cy="8" r="2.5" />
      </g>
      {p('M3.75 16H7.5', 'i-l2')}
      {p('M12.5 16h7.75', 'i-r2')}
      <g className="i-k2">
        <circle cx="10" cy="16" r="2.5" className="i-fill" />
        <circle cx="10" cy="16" r="2.5" />
      </g>
    </>
  ),
  'chevron-left': p('M15 5.5L8.5 12l6.5 6.5', 'i-left'),
  'chevron-right': p('M9 5.5l6.5 6.5L9 18.5', 'i-right'),
  'chevron-down': p('M5.5 9l6.5 6.5L18.5 9', 'i-down'),
  plus: p('M12 4.5v15M4.5 12h15', 'i-turn'),
  minus: p('M4.5 12h15', 'i-squash'),
  close: p('M6 6l12 12M18 6L6 18', 'i-turn'),
  send: p('M12 19.5v-15M5.5 11L12 4.5l6.5 6.5', 'i-up'),
  stop: <rect x="7" y="7" width="10" height="10" rx="2" fill="currentColor" />,
  check: <path d="M4.75 12.75l4.75 4.75L19.25 6.5" pathLength={1} className="i-draw" />,
  search: (
    <g className="i-look">
      <circle cx="10.75" cy="10.75" r="6.5" />
      {p('M15.5 15.5L20 20')}
    </g>
  ),
  camera: (
    <>
      {p('M3.5 9.5A2.5 2.5 0 0 1 6 7h1.6L9 4.9a1 1 0 0 1 .8-.4h4.4a1 1 0 0 1 .8.4L16.4 7H18a2.5 2.5 0 0 1 2.5 2.5V17a2.5 2.5 0 0 1-2.5 2.5H6A2.5 2.5 0 0 1 3.5 17z', 'i-body')}
      <circle cx="12" cy="13" r="3" className="i-lens" />
    </>
  ),
  calendar: (
    <>
      <rect x="3.75" y="5" width="16.5" height="15.5" rx="3" />
      {p('M8 3v4M16 3v4')}
    </>
  ),
  trash: (
    <>
      <g className="i-lid">{p('M4.5 7h15M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7')}</g>
      {p('M6.25 7l.8 11.2a2.5 2.5 0 0 0 2.5 2.3h4.9a2.5 2.5 0 0 0 2.5-2.3l.8-11.2M10.25 11v5M13.75 11v5')}
    </>
  ),
  copy: (
    <>
      {p('M11 8.5h7a2.5 2.5 0 0 1 2.5 2.5v7a2.5 2.5 0 0 1-2.5 2.5h-7A2.5 2.5 0 0 1 8.5 18v-7A2.5 2.5 0 0 1 11 8.5z', 'i-front')}
      {p('M5 15.2A2.5 2.5 0 0 1 3.5 13V6A2.5 2.5 0 0 1 6 3.5h7A2.5 2.5 0 0 1 15.2 5')}
    </>
  ),
  sync: <g className="i-spin">{p('M19.5 10A8 8 0 0 0 5 8M4.5 4v4.5H9M4.5 14a8 8 0 0 0 14.5 2M19.5 20v-4.5H15')}</g>,
  bookmark: p('M6 6.5A2.5 2.5 0 0 1 8.5 4h7A2.5 2.5 0 0 1 18 6.5V20l-6-4.5L6 20z', 'i-mark'),
  leaf: p('M6 18C4.5 10.5 9 5 19.5 4.5 19 15 13.5 19.5 6 18zM4.5 19.5l8-8'),
}

/** The line looks equally thick at every size, except where a small icon would clog up. */
const lineAt = (size: number) => Math.min(2.3, Math.round((1.8 * 24 * 100) / size) / 100)

export function Icon({ name, size = 20, day }: { name: string; size?: number; day?: number }) {
  return (
    <svg className="ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={lineAt(size)} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {day ? (
        <g className="i-page">
          {ICONS[name]}
          <text x="12" y="17" textAnchor="middle" fontSize="9" fontWeight="600" fill="currentColor" stroke="none">
            {day}
          </text>
        </g>
      ) : (
        ICONS[name]
      )}
    </svg>
  )
}

/** Run an icon's movement from the start, also when it is tapped again halfway. */
export function playIcon(root: Element | null | undefined) {
  root?.querySelectorAll(root.matches('button, label') ? 'svg.ic, svg.art' : 'svg.art').forEach((svg) => {
    svg.classList.remove('play')
    svg.getBoundingClientRect()
    svg.classList.add('play')
  })
}

/** One listener for the whole app: tapping a button, or a card with an illustrated icon, moves the icon in it. */
const TAPPABLE = 'button, label, .day-card, .macro-tile, .track-tile, .day-sum > div, .nu-sum > li'
/** Scan, Add and Meal start moving under the finger: right after the tap a page covers them. */
const EARLY = '.acts button, .acts label'
export function animateIconTaps() {
  let early: Element | null = null
  let at = 0
  document.addEventListener(
    'pointerdown',
    (e) => {
      const el = (e.target as Element).closest?.(EARLY)
      if (!el) return
      early = el
      at = performance.now()
      playIcon(el)
    },
    true,
  )
  document.addEventListener(
    'click',
    (e) => {
      const el = (e.target as Element).closest?.(TAPPABLE)
      if (el && el === early && performance.now() - at < 900) return
      playIcon(el)
    },
    true,
  )
}
