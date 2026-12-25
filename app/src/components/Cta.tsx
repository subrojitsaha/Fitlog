import type { ReactNode } from 'react'
import { Fold } from './motion'

/** The buttons a form ends with. They stay in reach at the bottom while the page scrolls under them, and say what is missing. */
export function Cta({ error, children }: { error?: string; children: ReactNode }) {
  return (
    <div className="cta">
      <Fold open={!!error}>
        <p className="st-note bad" role="alert">
          {error}
        </p>
      </Fold>
      <div className="cta-row">{children}</div>
    </div>
  )
}
