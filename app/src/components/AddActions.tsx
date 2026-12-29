import { useEffect, useRef } from 'react'
import { playIcon } from './icons'
import { Icon } from './ui'

/** Long enough to see the icon move before the page slides over it. */
const SEEN = 180

/**
 * Scan and Add, one piece of glass with a lighter lens over the camera, the same everywhere food can be added (Subro's design).
 * With `meal`, it becomes one button that creates a meal.
 */
export function AddActions({ scan, add, meal }: { scan: { label: string; onPick: (files: File[]) => void }; add: { label: string; onTap: () => void }; meal?: { on: boolean; onTap: () => void } }) {
  const box = useRef<HTMLDivElement>(null)
  const last = useRef(meal?.on)
  const wait = useRef(0)
  // Switching between My foods and My meals: the icons that come in introduce themselves.
  useEffect(() => {
    if (last.current === meal?.on) return
    last.current = meal?.on
    box.current?.querySelectorAll(meal?.on ? '.act-meal' : '.act-scan, .act-add').forEach(playIcon)
  }, [meal?.on])
  const soon = (go: () => void) => {
    window.clearTimeout(wait.current)
    wait.current = window.setTimeout(go, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : SEEN)
  }
  return (
    <div ref={box} className={`acts${meal?.on ? ' one' : ''}`}>
      <span className="acts-glass" aria-hidden="true">
        <i />
      </span>
      <div className="acts-pair" inert={meal?.on}>
        <label className="act-scan">
          <input
            type="file"
            accept="image/*"
            multiple
            aria-label={scan.label}
            onChange={(e) => {
              const files = [...(e.target.files ?? [])]
              e.target.value = ''
              if (files.length) scan.onPick(files)
            }}
          />
          <Icon name="camera" size={25} />
        </label>
        <button className="act-add" aria-label={add.label} onClick={() => soon(add.onTap)}>
          <Icon name="plus" size={25} />
        </button>
      </div>
      {meal && (
        <button className="act-meal" aria-label="Create meal" inert={!meal.on} onClick={() => soon(meal.onTap)}>
          <Icon name="dish" size={25} />
          Meal
        </button>
      )}
    </div>
  )
}
