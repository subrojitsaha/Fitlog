import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useFoods } from '../lib/live'
import { eaten, labelFood } from '../lib/ocr/label'
import type { TextLine } from '../lib/ocr/engine'
import { closeReader, openReader, readPhoto } from '../lib/ocr/reader'
import { FoodForm, type AddNewFood, type Scanned } from './FoodForm'
import { Swap } from './motion'
import { Icon, PanelHeader } from './ui'

const MOST = 3

interface Photo {
  file: File
  url: string
  /** Kept, so a photo already read isn't read twice. */
  lines?: TextLine[]
}

/** Photos and a note go in, a filled food form comes out. Without `to` the food is only saved, so nobody is asked how much they had. */
export function ScanFood({ files, to, name = '', pick, onAdd }: { files: File[]; to?: string; name?: string; pick?: ReactNode; onAdd?: AddNewFood }) {
  const [photos, setPhotos] = useState<Photo[]>(() => files.slice(0, MOST).map((file) => ({ file, url: URL.createObjectURL(file) })))
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [food, setFood] = useState<Scanned | null>(null)
  const picker = useRef<HTMLInputElement>(null)
  const urls = useRef(new Set<string>())
  const here = useRef(true)
  const brands = [...new Set(useFoods().map((f) => f.brand).filter((b): b is string => !!b))]
  photos.forEach((p) => urls.current.add(p.url))

  useEffect(() => {
    here.current = true
    // The reader loads while the note is being typed.
    openReader().catch(() => {})
    const made = urls.current
    return () => {
      here.current = false
      closeReader()
      made.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [])

  async function read() {
    if (busy || !photos.length) return
    setError('')
    try {
      const done: Photo[] = []
      for (const [i, p] of photos.entries()) {
        setBusy(photos.length > 1 ? `Reading photo ${i + 1} of ${photos.length}` : 'Reading the photo')
        done.push(p.lines ? p : { ...p, lines: await readPhoto(p.file) })
        if (!here.current) return
      }
      setPhotos(done)
      const label = labelFood(done.map((p) => p.lines!), brands)
      if (!Object.keys(label.n).length) return setError('No nutrition table found. Take that photo closer, flat and without glare.')
      setFood({ ...label, name: label.name || name, eaten: eaten(note, label) })
    } catch (e) {
      console.error(e)
      if (here.current) setError(navigator.onLine ? 'The photo could not be read. Try another one.' : 'The first scan needs internet to download the reader.')
    } finally {
      if (here.current) setBusy('')
    }
  }

  const page = food ? (
    <FoodForm
      to={to}
      scan={food}
      pick={pick}
      onAdd={onAdd}
      top={
        <div className="card sc-read">
          <span className="sc-pics">
            {photos.map((p) => (
              <img key={p.url} src={p.url} alt="" />
            ))}
          </span>
          <p>
            {food.doubt && <b>{food.doubt} </b>}
            Check it against the pack.
          </p>
          <button onClick={() => setFood(null)}>Change</button>
        </div>
      }
    />
  ) : (
    <>
      <PanelHeader title="Scan" />
      <div className="panel-body st-page scan">
        <input
          ref={picker}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const more = [...(e.target.files ?? [])].map((file) => ({ file, url: URL.createObjectURL(file) }))
            setPhotos((was) => [...was, ...more].slice(0, MOST))
            setError('')
            e.target.value = ''
          }}
        />
        <div className={`card sc-box${busy ? ' busy' : ''}`}>
          <div className="sc-photos">
            {photos.map((p, i) => (
              <div key={p.url} className="sc-photo">
                <img src={p.url} alt={`Photo ${i + 1}`} />
                {!busy && (
                  <button aria-label={`Remove photo ${i + 1}`} onClick={() => setPhotos(photos.filter((x) => x !== p))}>
                    <Icon name="close" size={16} />
                  </button>
                )}
              </div>
            ))}
            {photos.length < MOST && !busy && (
              <button className="sc-more" onClick={() => picker.current?.click()}>
                <Icon name="camera" size={24} />
                Add photo
              </button>
            )}
          </div>
          {to && <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="How much? 40g, half a pack" aria-label="How much did you have" disabled={!!busy} />}
        </div>
        <p className="st-note" role="status">
          <span key={busy || error} className="fade">
            {busy || error || `One photo of the nutrition table, one of the front for the name.${to ? '' : ' It goes to My foods, not the diary.'}`}
          </span>
        </p>
        <button className="primary-btn" onClick={read} disabled={!!busy || !photos.length} aria-busy={!!busy}>
          {busy ? 'Reading' : 'Fill in the details'}
        </button>
      </div>
    </>
  )

  return (
    <Swap id={food ? 'form' : 'photos'} order={food ? 1 : 0} className="days">
      {page}
    </Swap>
  )
}
