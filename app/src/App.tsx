import { useEffect, useRef, useState } from 'react'
import { today } from './lib/dates'
import { AddActions } from './components/AddActions'
import { FoodEditor } from './components/FoodEditor'
import { Library, type SavedTab } from './components/Library'
import { Settings } from './components/Settings'
import { SkyGlow } from './components/SkyGlow'
import { Today } from './components/Today'
import { AddFood } from './components/AddFood'
import { RecipeEditor } from './components/RecipeEditor'
import { ScanFood } from './components/ScanFood'
import { ScanToDiary } from './components/ScanToDiary'
import { useBackupWarning } from './components/BackupPage'
import { whenRestored } from './lib/backup'
import { Icon, NavContext, Panel, Sheet, toast, ToastHost, useNavStack } from './components/ui'
import { Swap } from './components/motion'
import { playIcon } from './components/icons'
import { uid, type MealSlot } from './lib/db'

/** Guess the meal from the time of day, so the + button needs no extra choice. */
function mealNow(): MealSlot {
  const h = new Date().getHours()
  if (h < 11) return 'breakfast'
  if (h < 16) return 'lunch'
  if (h < 19) return 'snacks'
  return 'dinner'
}

type Tab = 'today' | 'library' | 'settings'

const TABS: { key: Tab; label: string; icon: string }[] = [
  { key: 'today', label: 'Home', icon: 'home' },
  { key: 'library', label: 'Saved', icon: 'bowl' },
  { key: 'settings', label: 'Settings', icon: 'sliders' },
]

/**
 * Colours the iPhone status bar. iOS 26+ copies the background colour of a full-width fixed element at the top
 * of the page; older versions read theme-color. The page can't draw behind the bar without
 * "black-translucent", which iOS reads only when the icon is added, and adding it again wipes the app's data.
 */
const BAR = { sky: { light: '#DDD5FB', dark: '#2A2150' }, page: { light: '#F3F1FA', dark: '#0A0810' } }
/** The same colours under a sheet's backdrop (--scrim in theme.css), since the backdrop can't reach the bar. */
const BAR_DIM = { sky: { light: '#817A9A', dark: '#140F26' }, page: { light: '#8D899A', dark: '#07050C' } }

function StatusBarTint({ sky, dim }: { sky: boolean; dim: boolean }) {
  useEffect(() => {
    const c = (dim ? BAR_DIM : BAR)[sky ? 'sky' : 'page']
    document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((m) => {
      m.content = m.media.includes('dark') ? c.dark : c.light
    })
  }, [sky, dim])
  return <div className={`status-tint${sky ? ' sky' : ''}${dim ? ' dim' : ''}`} aria-hidden="true" />
}

export default function App() {
  const [tab, setTabRaw] = useState<Tab>('today')
  const scrolled = useRef(0)
  const tabIndex = TABS.findIndex((t) => t.key === tab)
  const setTab = (next: Tab) => {
    if (next === tab) return
    scrolled.current = window.scrollY
    setTabRaw(next)
    window.scrollTo(0, 0)
  }

  const [savedTab, setSavedTab] = useState<SavedTab>('foods')

  // Drag the pill along the tab bar; release snaps to the nearest tab.
  const barRef = useRef<HTMLElement>(null)
  const drag = useRef<{ x0: number; start: number; moved: boolean } | null>(null)
  const [dragX, setDragX] = useState<number | null>(null)
  const slot = () => (barRef.current ? barRef.current.clientWidth / TABS.length : 64)
  const onBarDown = (e: React.PointerEvent) => {
    drag.current = { x0: e.clientX, start: tabIndex * slot(), moved: false }
  }
  const onBarMove = (e: React.PointerEvent) => {
    const d = drag.current
    if (!d) return
    const dx = e.clientX - d.x0
    if (!d.moved && Math.abs(dx) < 8) return
    if (!d.moved) {
      d.moved = true
      barRef.current?.setPointerCapture(e.pointerId)
    }
    setDragX(Math.max(0, Math.min(d.start + dx, slot() * (TABS.length - 1))))
  }
  const onBarUp = () => {
    const d = drag.current
    drag.current = null
    if (!d?.moved || dragX == null) return setDragX(null)
    const i = Math.round(dragX / slot())
    setDragX(null)
    setTab(TABS[i].key)
  }
  // Sliding the pill to a tab moves its icon too, not only a tap.
  const shownTab = useRef(tab)
  useEffect(() => {
    if (shownTab.current === tab) return
    shownTab.current = tab
    playIcon(barRef.current?.querySelector('button.on'))
  }, [tab])
  const [date, setDate] = useState(today())
  const { stack, api } = useNavStack()
  const topPanel = stack.filter((p) => !p.sheet && !p.closing).pop()

  useBackupWarning()
  useEffect(() => whenRestored((n) => toast(`Restored ${n} items from your backup`)), [])

  // Jump back to today when the app is reopened on a new day.
  useEffect(() => {
    let last = today()
    const onVis = () => {
      if (document.visibilityState === 'visible' && today() !== last) {
        last = today()
        setDate(last)
      }
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  return (
    <NavContext.Provider value={api}>
      <div className={`app${stack[0] && !stack[0].sheet && !stack[0].closing ? ' under' : ''}`} aria-hidden={stack.length > 0 && !stack[stack.length - 1].closing}>
        <SkyGlow level={tab === 'today' ? 'full' : 'soft'} />
        <main className="tab-content">
          <Swap id={tab} order={tabIndex} scrolled={scrolled}>
            {tab === 'today' && <Today date={date} setDate={setDate} />}
            {tab === 'library' && <Library tab={savedTab} setTab={setSavedTab} />}
            {tab === 'settings' && <Settings />}
          </Swap>
        </main>
        <div className="dock">
          <nav
            className={`tabbar${dragX != null ? ' dragging' : ''}`}
            ref={barRef}
            onPointerDown={onBarDown}
            onPointerMove={onBarMove}
            onPointerUp={onBarUp}
            onPointerCancel={onBarUp}
            onClickCapture={(e) => {
              if (dragX != null) e.stopPropagation()
            }}
          >
            <span
              className="tab-pill"
              style={{ transform: dragX != null ? `translateX(${dragX}px) scale(1.06)` : `translateX(${tabIndex * 100}%)` }}
              aria-hidden="true"
            />
            {TABS.map((t) => (
              <button key={t.key} className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key)} aria-current={tab === t.key ? 'page' : undefined}>
                <Icon name={t.icon} size={25} />
                <span className="sr-only">{t.label}</span>
              </button>
            ))}
          </nav>
          {/* In Saved these make something to keep. Everywhere else they add to the diary. */}
          {tab === 'library' ? (
            <AddActions
              key="acts"
              scan={{ label: 'Scan a label to My foods', onPick: (files) => api.push(<ScanFood files={files} />) }}
              add={{ label: 'Create food', onTap: () => api.push(<FoodEditor />) }}
              meal={{ on: savedTab === 'meals', onTap: () => api.push(<RecipeEditor recipe={{ id: uid(), name: '', items: [], servings: 1, updatedAt: 0 }} isNew />) }}
            />
          ) : (
            <AddActions
              key="acts"
              scan={{ label: 'Scan a label to the diary', onPick: (files) => api.push(<ScanToDiary files={files} date={date} meal={mealNow()} />) }}
              add={{ label: 'Add to diary', onTap: () => api.push(<AddFood date={date} meal={mealNow()} />) }}
              meal={{ on: false, onTap: () => {} }}
            />
          )}
        </div>
      </div>
      {stack.map((p, i) =>
        p.sheet ? (
          <Sheet key={p.key} closing={p.closing}>
            {p.node}
          </Sheet>
        ) : (
          <Panel key={p.key} closing={p.closing} under={!!stack[i + 1] && !stack[i + 1].sheet && !stack[i + 1].closing}>
            {p.node}
          </Panel>
        ),
      )}
      <StatusBarTint sky={topPanel ? !!topPanel.sky : true} dim={stack.some((p) => p.sheet && !p.closing)} />
      <ToastHost />
    </NavContext.Provider>
  )
}
