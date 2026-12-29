import { useEffect, useRef, useState } from 'react'
import { useFoods } from '../lib/live'
import { askGemini, BadKey, geminiKey } from '../lib/gemini'
import { eaten, labelFood, type LabelFood } from '../lib/ocr/label'
import type { TextLine } from '../lib/ocr/engine'
import { closeReader, openReader, readPhoto } from '../lib/ocr/reader'
import { Cta } from './Cta'
import { FoodForm, type AddNewFood, type Ask, type Scanned } from './FoodForm'
import { Swap } from './motion'
import { Icon, PanelHeader } from './ui'

const MOST = 3

/** Google's own words, cut short, or what a stopped request means. */
const reason = (e: unknown) => (e instanceof DOMException && e.name === 'TimeoutError' ? 'too slow' : e instanceof TypeError ? 'no connection' : /quota|exceeded|rate/i.test(String(e)) ? 'free scans used up for today' : (e instanceof Error ? e.message : String(e)).split(/[.\n]/)[0].slice(0, 60))

interface Photo {
  file: File
  url: string
  /** Kept, so a photo already read isn't read twice. */
  lines?: TextLine[]
}

/** Photos and a note go in, a filled food form comes out. Without `to` the food is only saved, so nobody is asked how much they had. */
export function ScanFood({ files, to, name = '', ask, onAdd }: { files: File[]; to?: string; name?: string; ask?: Ask; onAdd?: AddNewFood }) {
  const [photos, setPhotos] = useState<Photo[]>(() => files.slice(0, MOST).map((file) => ({ file, url: URL.createObjectURL(file) })))
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [food, setFood] = useState<Scanned | null>(null)
  /** Why the phone read the photos when Gemini should have. */
  const [aside, setAside] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const urls = useRef(new Set<string>())
  const here = useRef(true)
  const brands = [...new Set(useFoods().map((f) => f.brand).filter((b): b is string => !!b))]
  photos.forEach((p) => urls.current.add(p.url))

  useEffect(() => {
    here.current = true
    // The phone's own reader loads while the note is being typed, unless Gemini is going to read.
    void geminiKey().then((key) => {
      if (here.current && !(key && navigator.onLine)) openReader().catch(() => {})
    })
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
    setAside('')
    try {
      const label = (await withGemini()) ?? (await onPhone())
      if (!here.current) return
      if (!Object.keys(label.n).length) return setError('No nutrition table found. Take that photo closer, flat and without glare.')
      setFood({ ...label, name: label.name || name, eaten: eaten(note, label) })
    } catch (e) {
      console.error(e)
      if (here.current) setError(navigator.onLine ? 'The photo could not be read. Try another one.' : 'The first scan needs internet to download the reader.')
    } finally {
      if (here.current) setBusy('')
    }
  }

  /** Gemini reads when there is a key and internet. Anything else, and the phone does it. */
  async function withGemini(): Promise<LabelFood | null> {
    const key = await geminiKey()
    if (!key || !navigator.onLine) return null
    setBusy(photos.length > 1 ? 'Reading the photos' : 'Reading the photo')
    try {
      const label = await askGemini(key, photos.map((p) => p.file))
      // A brand saved before keeps its spelling.
      const same = brands.find((b) => b.toLowerCase().replace(/[^a-z0-9]/g, '') === label.brand.toLowerCase().replace(/[^a-z0-9]/g, ''))
      return Object.keys(label.n).length ? { ...label, brand: same ?? label.brand } : null
    } catch (e) {
      console.error(e)
      setAside(e instanceof BadKey ? 'Google refused your key, so the phone read this. Check it in Settings.' : `Gemini didn't answer (${reason(e)}), so the phone read this.`)
      return null
    }
  }

  async function onPhone(): Promise<LabelFood> {
    const done: Photo[] = []
    for (const [i, p] of photos.entries()) {
      if (here.current) setBusy(photos.length > 1 ? `Reading photo ${i + 1} of ${photos.length}` : 'Reading the photo')
      done.push(p.lines ? p : { ...p, lines: await readPhoto(p.file) })
      if (!here.current) break
    }
    if (here.current) setPhotos(done)
    return labelFood(done.map((p) => p.lines!), brands)
  }

  const page = food ? (
    <FoodForm
      to={to}
      scan={food}
      ask={ask}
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
            {aside && `${aside} `}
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
          {(to || ask?.first === 'diary') && <textarea value={note} onChange={(e) => setNote(e.target.value)} rows={2} placeholder="How much? 40g, half a pack" aria-label="How much did you have" disabled={!!busy} />}
        </div>
        <p className="st-note" role="status">
          <span key={busy} className="fade">
            {busy || 'One photo of the nutrition table, one of the front for the name.'}
          </span>
        </p>
        <Cta error={error}>
          <button className="primary-btn" onClick={read} disabled={!!busy || !photos.length} aria-busy={!!busy}>
            {busy ? 'Reading' : 'Fill in the details'}
          </button>
        </Cta>
      </div>
    </>
  )

  return (
    <Swap id={food ? 'form' : 'photos'} order={food ? 1 : 0} className="days">
      {page}
    </Swap>
  )
}
