import { Icon, NumberInput } from './ui'

/** One big number with less and more on each side. Tap the number to type. A new `unit` fades its number in. */
export function AmountField({ value, onChange, step, least, most = Infinity, unit, label, note }: { value: number | undefined; onChange: (v: number | undefined) => void; step: number | ((dir: 1 | -1, value: number) => number); least: number; most?: number; unit?: string | number; label: string; note: string }) {
  const v = value ?? 0
  const go = (dir: 1 | -1) => {
    const next = typeof step === 'number' ? v + dir * step : step(dir, v)
    onChange(Math.round(Math.max(least, Math.min(most, next)) * 100) / 100)
  }
  return (
    <div className="es-amount">
      <button className="es-step" aria-label="Less" disabled={v <= least} onClick={() => go(-1)}>
        <Icon name="minus" size={26} />
      </button>
      <div key={unit} className={`es-value${unit == null ? '' : ' fade'}`}>
        <NumberInput value={value} onChange={onChange} className={`es-input${String(v).length > 4 ? ' long' : ''}`} placeholder="0" label={label} />
        <span className="es-unit">{note}</span>
      </div>
      <button className="es-step" aria-label="More" disabled={v >= most} onClick={() => go(1)}>
        <Icon name="plus" size={26} />
      </button>
    </div>
  )
}
