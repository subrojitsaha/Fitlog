import { Icon } from './ui'

/**
 * Scan and Add, two circles tucked into each other, the same everywhere food can be added.
 * With `meal`, they slide together into one circle that creates a meal.
 */
export function AddActions({ scan, add, meal }: { scan: { label: string; onPick: (files: File[]) => void }; add: { label: string; onTap: () => void }; meal?: { on: boolean; onTap: () => void } }) {
  return (
    <div className="acts">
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
          <Icon name="plus" size={26} />
        </button>
      </div>
      {meal && (
        <button className="act-meal" aria-label="Create meal" inert={!meal.on} onClick={meal.onTap}>
          <Icon name="new-meal" size={30} />
        </button>
      )}
    </div>
  )
}
