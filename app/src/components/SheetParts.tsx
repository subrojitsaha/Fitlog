import type { ReactNode } from 'react'
import { Icon } from './ui'

/** Every bottom sheet opens with this: what it is about, and one line under it. */
export function SheetHead({ title, sub }: { title: ReactNode; sub?: ReactNode }) {
  return (
    <header className="sheet-head">
      <h2>{title}</h2>
      {sub && <p>{sub}</p>}
    </header>
  )
}

/** The switch for My foods, the same on the form and in the sheets. */
export function KeepSwitch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="fe-keep">
      <Icon name="bookmark" size={22} />
      <span>{label}</span>
      <input type="checkbox" role="switch" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <i aria-hidden />
    </label>
  )
}
