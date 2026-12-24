import type { ReactNode } from 'react'

/**
 * Icons on a 24px grid: one round line, soft corners, no fills.
 * Each is split into parts, so a tap can move the part that means something:
 * a door opens, steam rises, a slider slides. The movements are in theme.css under "Icon taps".
 */
const p = (d: string, part?: string) => <path d={d} className={part} />

const ICONS: Record<string, ReactNode> = {
  home: (
    <>
      {p('M4 11.2c0-1 .4-1.9 1.2-2.5l4.9-4a3 3 0 0 1 3.8 0l4.9 4c.8.6 1.2 1.5 1.2 2.5v5.6a3.7 3.7 0 0 1-3.7 3.7H7.7A3.7 3.7 0 0 1 4 16.8z', 'i-house')}
      {p('M9.6 20.4v-3.8a2.4 2.4 0 0 1 4.8 0v3.8', 'i-door')}
    </>
  ),
  bowl: (
    <>
      {p('M9.2 7.4c-1-1.3 1-2.4 0-3.8', 'i-steam')}
      {p('M14.2 7.4c-1-1.3 1-2.4 0-3.8', 'i-steam i-late')}
      {p('M4.9 11h14.2c1 0 1.8.9 1.6 1.9a8.85 8.85 0 0 1-17.4 0c-.2-1 .6-1.9 1.6-1.9z', 'i-bowl')}
    </>
  ),
  sliders: (
    <>
      {p('M4 8h7.2', 'i-l1')}
      {p('M16.8 8H20', 'i-r1')}
      <circle cx="14" cy="8" r="2.8" className="i-k1" />
      {p('M4 16h3.2', 'i-l2')}
      {p('M12.8 16H20', 'i-r2')}
      <circle cx="10" cy="16" r="2.8" className="i-k2" />
    </>
  ),
  'chevron-left': p('M14.6 5.8l-4.9 5.1a1.6 1.6 0 0 0 0 2.2l4.9 5.1', 'i-left'),
  'chevron-right': p('M9.4 5.8l4.9 5.1a1.6 1.6 0 0 1 0 2.2l-4.9 5.1', 'i-right'),
  'chevron-down': p('M5.8 9.4l5.1 4.9a1.6 1.6 0 0 0 2.2 0l5.1-4.9', 'i-down'),
  plus: p('M12 5.2v13.6M5.2 12h13.6', 'i-turn'),
  minus: p('M5.2 12h13.6', 'i-squash'),
  close: p('M6.8 6.8l10.4 10.4M17.2 6.8L6.8 17.2', 'i-turn'),
  check: <path d="M5.3 12.8l3.6 3.6a1.3 1.3 0 0 0 1.9 0l7.9-8.6" pathLength={1} className="i-draw" />,
  search: <g className="i-look">{p('M11 4.2a6.8 6.8 0 1 1 0 13.6 6.8 6.8 0 0 1 0-13.6zM16.2 16.2l3.6 3.6')}</g>,
  camera: (
    <>
      {p('M3.5 10.8a3.3 3.3 0 0 1 3.3-3.3h.4c.7 0 1.3-.3 1.7-.9l.3-.5A2.3 2.3 0 0 1 11.1 5h1.8a2.3 2.3 0 0 1 1.9 1.1l.3.5c.4.6 1 .9 1.7.9h.4a3.3 3.3 0 0 1 3.3 3.3v4.9a3.3 3.3 0 0 1-3.3 3.3H6.8a3.3 3.3 0 0 1-3.3-3.3z')}
      <circle cx="12" cy="13.1" r="2.9" className="i-pop" />
    </>
  ),
  trash: (
    <>
      <g className="i-lid">{p('M4.8 7.2h14.4M9 7V6.2A2.2 2.2 0 0 1 11.2 4h1.6A2.2 2.2 0 0 1 15 6.2V7')}</g>
      {p('M6.4 7.2l.6 10a3.2 3.2 0 0 0 3.2 3h3.6a3.2 3.2 0 0 0 3.2-3l.6-10M10.4 11.6v4M13.6 11.6v4')}
    </>
  ),
  edit: <g className="i-write">{p('M5 16.1L15 6.1a2.7 2.7 0 0 1 3.9 3.9l-10 10c-.3.3-.6.4-1 .4H5.7a1.2 1.2 0 0 1-1.2-1.2v-2.1c0-.4.2-.7.5-1zM13.4 7.8l3.8 3.8')}</g>,
  copy: (
    <>
      {p('M12.2 8.8h4.6a3.4 3.4 0 0 1 3.4 3.4v4.6a3.4 3.4 0 0 1-3.4 3.4h-4.6a3.4 3.4 0 0 1-3.4-3.4v-4.6a3.4 3.4 0 0 1 3.4-3.4z', 'i-front')}
      {p('M5.6 15A3.2 3.2 0 0 1 3.8 12V7.2a3.4 3.4 0 0 1 3.4-3.4H12a3.2 3.2 0 0 1 3 1.8')}
    </>
  ),
  sync: <g className="i-spin">{p('M19.6 9.6A8 8 0 0 0 5.3 7.7M4.6 4.2v3.2c0 .5.4.9.9.9h3.2M4.4 14.4a8 8 0 0 0 14.3 1.9M19.4 19.8v-3.2c0-.5-.4-.9-.9-.9h-3.2')}</g>,
  bookmark: p('M6.2 7.4A3.4 3.4 0 0 1 9.6 4h4.8a3.4 3.4 0 0 1 3.4 3.4v11.2c0 1-1.1 1.6-1.9 1l-3.1-2.2a1.4 1.4 0 0 0-1.6 0l-3.1 2.2c-.8.6-1.9 0-1.9-1z', 'i-pop'),
  leaf: p('M5.2 18.8c-1.3-7 2.6-13.5 12.5-14.3a1.7 1.7 0 0 1 1.8 1.8c-.8 9.9-7.3 13.8-14.3 12.5zM5.2 18.8l7.3-7.3'),
}

export function Icon({ name, size = 20 }: { name: string; size?: number }) {
  return (
    <svg className="ic" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICONS[name]}
    </svg>
  )
}

/** Run an icon's movement from the start, also when it is tapped again halfway. */
export function playIcon(root: Element | null | undefined) {
  root?.querySelectorAll('svg.ic').forEach((svg) => {
    svg.classList.remove('play')
    svg.getBoundingClientRect()
    svg.classList.add('play')
  })
}

/** One listener for the whole app: every button with an icon moves it when tapped. */
export function animateIconTaps() {
  document.addEventListener('click', (e) => playIcon((e.target as Element).closest?.('button, label')), true)
}
