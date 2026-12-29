import { Icon } from './ui'

/**
 * Scan and Add, one piece of glass with a lighter lens over the camera, the same everywhere food can be added (Subro's design).
 * With `meal`, it becomes one button that creates a meal.
 */
export function AddActions({ scan, add, meal }: { scan: { label: string; onPick: (files: File[]) => void }; add: { label: string; onTap: () => void }; meal?: { on: boolean; onTap: () => void } }) {
  return (
    <div className={`acts${meal?.on ? ' one' : ''}`}>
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
        <button className="act-add" aria-label={add.label} onClick={add.onTap}>
          <Icon name="plus" size={22} />
        </button>
      </div>
      {meal && (
        <button className="act-meal" aria-label="Create meal" inert={!meal.on} onClick={meal.onTap}>
          <Icon name="dish" size={25} />
          Meal
        </button>
      )}
    </div>
  )
}
