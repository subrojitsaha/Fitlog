import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useFoods } from '../lib/live'
import { askGemini, BadKey, geminiKey } from '../lib/gemini'
import { eaten, labelFood, type LabelFood } from '../lib/ocr/label'
import type { TextLine } from '../lib/ocr/engine'
import { closeReader, openReader, readPhoto } from '../lib/ocr/reader'
import { FoodForm, type AddNewFood, type Ask, type Scanned } from './FoodForm'
import { Fold, Swap } from './motion'
import { ScanGlow } from './SkyGlow'
import { Icon, useNav } from './ui'

const MOST = 3
const AMOUNTS = ['1 serving', 'Half the pack', 'Whole pack']

/** One per scan, in turn, so scans on the same day greet you differently. */
const HELLOS = ['Small steps still count', 'Look at you, showing up again', 'Future you says thanks', 'One good choice at a time', "You're doing better than you think", 'Fuel up, you have big things to do']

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
  const nav = useNav()
  const [hello] = useState(() => (Number(localStorage.getItem('scans')) || 0) % HELLOS.length)
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState<{ title: string; tip: string } | null>(null)
  const [food, setFood] = useState<Scanned | null>(null)
  /** Why the phone read the photos when Gemini should have. */
  const [aside, setAside] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const urls = useRef(new Set<string>())
  const here = useRef(true)
  /** Counts the readings, so one that was stopped can't answer later. */
  const turn = useRef(0)
  const asksAmount = !!to || ask?.first === 'diary'
  const brands = [...new Set(useFoods().map((f) => f.brand).filter((b): b is string => !!b))]
  photos.forEach((p) => urls.current.add(p.url))

  useEffect(() => {
    here.current = true
    localStorage.setItem('scans', String(hello + 1))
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

  // The message box stays above the keyboard.
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const fit = () => {
      const hidden = view.scale > 1.01 ? 0 : Math.max(0, window.innerHeight - view.height - view.offsetTop)
      pics.current?.style.setProperty('--keys', `${hidden > 60 ? Math.round(hidden) : 0}px`)
    }
    view.addEventListener('resize', fit)
    view.addEventListener('scroll', fit)
    return () => {
      view.removeEventListener('resize', fit)
      view.removeEventListener('scroll', fit)
    }
  }, [])

  /** The photos fly between the message box and the message. */
  const spots = useRef(new Map<string, DOMRect>())
  const pics = useRef<HTMLDivElement>(null)
  const move = () => pics.current?.querySelectorAll<HTMLElement>('[data-pic]').forEach((el) => spots.current.set(el.dataset.pic!, el.getBoundingClientRect()))
  useLayoutEffect(() => {
    if (!spots.current.size) return
    const was = spots.current
    spots.current = new Map()
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    pics.current?.querySelectorAll<HTMLElement>('[data-pic]').forEach((el) => {
      const from = was.get(el.dataset.pic!)
      const to = el.getBoundingClientRect()
      if (from) el.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`, transformOrigin: '0 0' }, { transform: 'none', transformOrigin: '0 0' }], { duration: 520, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' })
    })
  }, [busy, error])

  function stop() {
    turn.current++
    move()
    setBusy('')
  }

  async function read() {
    if (busy || !photos.length) return
    const mine = ++turn.current
    const live = () => here.current && turn.current === mine
    ;(document.activeElement as HTMLElement | null)?.blur()
    move()
    setError(null)
    setAside('')
    setBusy(photos.length > 1 ? 'Reading your photos' : 'Reading your photo')
    const fail = (title: string, tip: string) => {
      move()
      setError({ title, tip })
      setBusy('')
    }
    try {
      const label = (await withGemini(live)) ?? (live() ? await onPhone(live) : null)
      if (!live() || !label) return
      if (!Object.keys(label.n).length) return fail('No nutrition table found', 'Take that photo closer, flat and without glare.')
      setFood({ ...label, name: label.name || name, eaten: eaten(note, label) })
    } catch (e) {
      console.error(e)
      if (!live()) return
      if (navigator.onLine) fail("Couldn't read the photo", 'Try another one, with more light.')
      else fail("You're offline", 'The first scan needs internet, to download the reader.')
    }
  }

  /** Gemini reads when there is a key and internet. Anything else, and the phone does it. */
  async function withGemini(live: () => boolean): Promise<LabelFood | null> {
    const key = await geminiKey()
    if (!key || !navigator.onLine) return null
    try {
      const label = await askGemini(key, photos.map((p) => p.file))
      // A brand saved before keeps its spelling.
      const same = brands.find((b) => b.toLowerCase().replace(/[^a-z0-9]/g, '') === label.brand.toLowerCase().replace(/[^a-z0-9]/g, ''))
      return Object.keys(label.n).length ? { ...label, brand: same ?? label.brand } : null
    } catch (e) {
      console.error(e)
      if (live()) setAside(e instanceof BadKey ? 'Google refused your key, so the phone read this. Check it in Settings.' : `Gemini didn't answer (${reason(e)}), so the phone read this.`)
      return null
    }
  }

  async function onPhone(live: () => boolean): Promise<LabelFood | null> {
    const done: Photo[] = []
    for (const [i, p] of photos.entries()) {
      if (live() && photos.length > 1) setBusy(`Reading photo ${i + 1} of ${photos.length}`)
      done.push(p.lines ? p : { ...p, lines: await readPhoto(p.file) })
      if (!live()) return null
    }
    setPhotos(done)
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
          <button onClick={() => (setBusy(''), setFood(null))}>Change</button>
        </div>
      }
    />
  ) : (
    <>
      <header className="panel-header ch-top">
        <h1 className="sr-only">Scan</h1>
        <button className="back-btn" onClick={nav.pop} aria-label="Close">
          <Icon name="close" size={24} />
        </button>
      </header>
      <div className="panel-body st-page scan" ref={pics}>
        <input
          ref={picker}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const more = [...(e.target.files ?? [])].map((file) => ({ file, url: URL.createObjectURL(file) }))
            setPhotos((was) => [...was, ...more].slice(0, MOST))
            setError(null)
            e.target.value = ''
          }}
        />
        {busy ? (
          <div className="ch-talk">
            <div className="ch-mine">
              <div className="ch-sent">
                {photos.map((p, i) => (
                  <img key={p.url} data-pic={p.url} src={p.url} alt={`Photo ${i + 1}`} />
                ))}
              </div>
              {note.trim() && <p>{note.trim()}</p>}
            </div>
            <p className="ch-reading" role="status">
              <span key={busy} className="fade">
                {busy}
              </span>
            </p>
          </div>
        ) : (
          <div className="ch-hello" key={error?.title ?? (photos.length ? 'ask' : 'none')} role={error ? 'alert' : undefined}>
            <h2>{error?.title ?? (photos.length ? HELLOS[hello] : 'Add a photo of the pack')}</h2>
            {error && <p>{error.tip}</p>}
          </div>
        )}
        <div className="ch-dock">
          {asksAmount && (
            <Fold open={!busy && !!photos.length}>
              <div className="ch-picks">
                {AMOUNTS.map((a) => (
                  <button key={a} aria-pressed={note === a} onClick={() => setNote(note === a ? '' : a)}>
                    {a}
                  </button>
                ))}
              </div>
            </Fold>
          )}
          <form
            className="ch-box"
            onSubmit={(e) => {
              e.preventDefault()
              if (!busy) void read()
            }}
          >
            {!busy && photos.length > 0 && (
              <div className="ch-photos">
                {photos.map((p, i) => (
                  <div key={p.url} className="ch-photo">
                    <img data-pic={p.url} src={p.url} alt={`Photo ${i + 1}`} />
                    <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => (setError(null), setPhotos(photos.filter((x) => x !== p)))}>
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="ch-row">
              <button type="button" className="ch-add" aria-label="Add photo" disabled={!!busy || photos.length >= MOST} onClick={() => picker.current?.click()}>
                <Icon name="plus" size={24} />
                {!asksAmount && <span>Add photo</span>}
              </button>
              {asksAmount ? (
                <input value={busy ? '' : note} onChange={(e) => setNote(e.target.value)} placeholder={busy ? '' : 'How much? Like 40g'} aria-label="How much did you have" enterKeyHint="send" autoComplete="off" disabled={!!busy} />
              ) : (
                <i />
              )}
              {busy ? (
                <button type="button" key="stop" className="ch-send" aria-label="Stop" onClick={stop}>
                  <Icon name="stop" size={24} />
                </button>
              ) : (
                <button key="send" className="primary-btn ch-send" aria-label="Read the photos" disabled={!photos.length}>
                  <Icon name="send" size={24} />
                </button>
              )}
            </div>
          </form>
        </div>
      </div>
    </>
  )

  return (
    <>
      <ScanGlow busy={!!busy && !food} off={!!food} />
      <Swap id={food ? 'form' : 'photos'} order={food ? 1 : 0} className="days">
        {page}
      </Swap>
    </>
  )
}
