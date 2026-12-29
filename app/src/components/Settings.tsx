import { useEffect, useState, type ReactNode } from 'react'
import { db, DEFAULT_GOALS, getSetting, save, setSetting, type Goals } from '../lib/db'
import { backUp } from '../lib/backup'
import { BadKey, checkKey } from '../lib/gemini'
import SCRIPT from '../lib/fitlog-script.gs?raw'
import { useLive, useSetting } from '../lib/live'
import { useGoals } from '../lib/stats'
import { syncSheet } from '../lib/sheet'
import { BackupPage, useBackupWord } from './BackupPage'
import { AmountField } from './AmountField'
import { Cta } from './Cta'
import { Fold } from './motion'
import { SheetHead } from './SheetParts'
import { Icon, NumberInput, PanelHeader, toast, useNav } from './ui'

/**
 * Settings only shows what is set. Every change happens one step in, on its own page with a Save button,
 * so scrolling past can't alter anything.
 */
export function Settings() {
  const nav = useNav()
  const goals = useGoals()
  const sheet = useSetting('sheetUrl', '')
  const checked = useSetting('sheetLastSync', 0)
  const hasSteps = useLive('hasSteps', async () => (await db.steps.filter((s) => !s.deleted).count()) > 0)
  const gemini = useSetting('geminiKey', '')
  const backupWord = useBackupWord()
  const g = gramsOf(goals.kcal, splitOf(goals))
  return (
    <div className="screen saved settings">
      <div className="screen-title">
        <h1>Settings</h1>
      </div>
      <Group title="Daily goals">
        <Row title="Calories and macros" sub={`P ${g.protein}g, C ${g.carbs}g, F ${g.fat}g`} value={`${goals.kcal} cal`} onOpen={() => nav.push(<GoalsPage goals={goals} />)} />
        <Row title="Steps" value={goals.steps.toLocaleString('en-IN')} onOpen={() => nav.push(<StepsGoal goals={goals} />, { sheet: true })} />
        <Row title="Burned calories" value={`${goals.activePct ?? 100}% added`} onOpen={() => nav.push(<BurnedShare goals={goals} />, { sheet: true })} />
      </Group>
      <Group title="Connections">
        <Row title="Food sheet" value={sheet === undefined ? '' : sheet ? 'Connected' : 'Not set up'} onOpen={() => nav.push(<SheetPage link={sheet ?? ''} checked={checked ?? 0} />)} />
        <Row title="Steps from Apple Health" value={hasSteps === undefined ? '' : hasSteps ? 'Connected' : 'Not set up'} onOpen={() => nav.push(<HealthPage />)} />
        <Row title="Scan with Gemini" value={gemini === undefined ? '' : gemini ? 'Connected' : 'Not set up'} onOpen={() => nav.push(<GeminiPage saved={gemini ?? ''} />)} />
      </Group>
      <Group title="Your data">
        <Row title="Backup" value={backupWord} onOpen={() => nav.push(<BackupPage onScript={() => nav.push(<HealthPage />)} />)} />
        <Row title="Where food data comes from" onOpen={() => nav.push(<AboutData />, { sheet: true })} />
      </Group>
    </div>
  )
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="st-group">
      <h2 className="label">{title}</h2>
      <div className="card list">{children}</div>
    </section>
  )
}

function Row({ title, sub, value, onOpen }: { title: string; sub?: string; value?: string; onOpen: () => void }) {
  return (
    <button className="row" onClick={onOpen}>
      <span className="row-main">
        <span className="row-title">{title}</span>
        {sub && <span className="row-sub">{sub}</span>}
      </span>
      {value && <span className="st-value">{value}</span>}
      <Icon name="chevron-right" size={18} />
    </button>
  )
}

type Split = { protein: number; carbs: number; fat: number }

function splitOf(g: Goals): Split {
  if (g.pct) return g.pct
  const k = g.kcal || 2000
  const protein = Math.round(((g.protein * 4) / k) * 100)
  const fat = Math.round(((g.fat * 9) / k) * 100)
  return { protein, fat, carbs: Math.max(0, 100 - protein - fat) }
}

/** Grams from calories and % split: protein and carbs 4 kcal/g, fat 9 kcal/g. */
function gramsOf(kcal: number, s: Split) {
  return {
    protein: Math.round((kcal * s.protein) / 100 / 4),
    carbs: Math.round((kcal * s.carbs) / 100 / 4),
    fat: Math.round((kcal * s.fat) / 100 / 9),
  }
}

const saveGoals = (goals: Goals, change: Partial<Goals>) => save(db.prefs, { ...DEFAULT_GOALS, ...goals, ...change, id: 'goals' })

function GoalsPage({ goals }: { goals: Goals }) {
  const nav = useNav()
  const [kcal, setKcal] = useState<number | undefined>(goals.kcal)
  const [split, setSplit] = useState<Split>(splitOf(goals))
  const grams = gramsOf(kcal ?? 0, split)
  const total = split.protein + split.carbs + split.fat
  const row = (k: keyof Split, label: string) => (
    <label className="st-line">
      <span>{label}</span>
      <NumberInput value={split[k]} onChange={(v) => setSplit({ ...split, [k]: v ?? 0 })} />
      <em>%</em>
      <strong>{grams[k]}g</strong>
    </label>
  )
  return (
    <>
      <PanelHeader title="Daily goals" />
      <div className="panel-body st-page">
        <AmountField value={kcal} onChange={setKcal} step={50} least={50} label="Calories a day" note="calories a day" />
        <div className="card st-lines">
          {row('protein', 'Protein')}
          {row('carbs', 'Carbs')}
          {row('fat', 'Fat')}
        </div>
        <p className="st-note">Share of your calories. The grams follow.</p>
        <Cta error={total === 100 ? '' : `These add up to ${total}%. Make it 100% to save.`}>
          <button
            className="primary-btn"
            disabled={total !== 100 || !kcal}
            onClick={async () => {
              await saveGoals(goals, { kcal: kcal!, pct: split, ...grams })
              toast('Goals saved')
              nav.pop()
            }}
          >
            Save
          </button>
        </Cta>
      </div>
    </>
  )
}

function StepsGoal({ goals }: { goals: Goals }) {
  const nav = useNav()
  const [steps, setSteps] = useState<number | undefined>(goals.steps)
  return (
    <SettingSheet title="Steps">
      <AmountField value={steps} onChange={setSteps} step={500} least={500} label="Steps a day" note="steps a day" />
      <button
        className="primary-btn"
        disabled={!steps}
        onClick={async () => {
          await saveGoals(goals, { steps: steps! })
          toast('Steps goal saved')
          nav.pop()
        }}
      >
        Save
      </button>
    </SettingSheet>
  )
}

function BurnedShare({ goals }: { goals: Goals }) {
  const nav = useNav()
  const [pct, setPct] = useState<number | undefined>(goals.activePct ?? 100)
  return (
    <SettingSheet title="Burned calories" body="How much of what you burn is added to that day's calories. At 0% your goal never changes.">
      <AmountField value={pct} onChange={(v) => setPct(v == null ? v : Math.min(100, v))} step={10} least={0} most={100} label="Percent added" note="% added" />
      <button
        className="primary-btn"
        disabled={pct == null}
        onClick={async () => {
          await saveGoals(goals, { activePct: pct! })
          toast('Saved')
          nav.pop()
        }}
      >
        Save
      </button>
    </SettingSheet>
  )
}

function SettingSheet({ title, body, children }: { title: string; body?: string; children?: ReactNode }) {
  return (
    <div className="sheet-body">
      <SheetHead title={title} sub={body} />
      {children}
    </div>
  )
}

function SheetPage({ link, checked }: { link: string; checked: number }) {
  const [saved, setSaved] = useState(link)
  const [url, setUrl] = useState(link)
  const [editing, setEditing] = useState(false)
  const [msg, setMsg] = useState('')
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [last, setLast] = useState(checked)
  async function pull() {
    setBusy(true)
    setFailed(false)
    setMsg('')
    await setSetting('sheetUrl', url.trim())
    setSaved(url.trim())
    setEditing(false)
    try {
      const r = await syncSheet()
      if (r) {
        const parts = [r.added && `${r.added} new`, r.updated && `${r.updated} updated`, r.removed && `${r.removed} removed`, r.logged && `${r.logged} diary entr${r.logged === 1 ? 'y' : 'ies'} from Log`].filter(Boolean)
        setMsg(parts.length ? `Done: ${parts.join(', ')}.` : 'Already up to date.')
        setLast(Date.now())
      }
    } catch (e) {
      setFailed(true)
      setMsg(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }
  const form = editing || saved === ''
  const status = msg || (last > 0 ? `Last checked ${new Date(last).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}` : '')
  return (
    <>
      <PanelHeader title="Food sheet" />
      <div className="panel-body st-page">
        <div className={`card bk-state ${failed ? 'failed' : busy ? 'saving' : saved ? 'saved' : 'waiting'}`} role="status">
          <i aria-hidden="true">
            <Icon name={failed ? 'close' : busy || !saved ? 'sync' : 'check'} size={24} />
          </i>
          <div>
            <h2>{failed ? 'Not working' : busy ? 'Checking' : saved ? 'Connected' : 'Not set up'}</h2>
            {status && <p>{status}</p>}
          </div>
        </div>
        <p className="st-text">Foods in your Google Sheet show up in My foods, and its Log tab fills your diary. The app checks it by itself while it's open.</p>
        <Fold open={form} gap={20}>
          <label className="field">
            <span>Sheet link</span>
            <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          </label>
        </Fold>
        {saved && (
          <button
            className="st-quiet"
            onClick={() => {
              setUrl(saved)
              setEditing(!editing)
            }}
          >
            {editing ? 'Cancel' : 'Change sheet link'}
          </button>
        )}
        <Cta>
          <button className="primary-btn" disabled={!url.trim() || busy} onClick={pull}>
            {busy ? 'Checking' : form ? 'Save and connect' : 'Check now'}
          </button>
        </Cta>
      </div>
    </>
  )
}

/** The person's own Google key, for reading label photos. */
function GeminiPage({ saved }: { saved: string }) {
  const [key, setKey] = useState(saved)
  const [typed, setTyped] = useState('')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const form = editing || !key
  async function connect() {
    const k = form ? typed.trim() : key
    setBusy(true)
    setError('')
    try {
      await checkKey(k)
      await setSetting('geminiKey', k)
      setKey(k)
      setTyped('')
      setEditing(false)
      toast(form ? 'Connected' : 'The key works')
    } catch (e) {
      setError(e instanceof BadKey || e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }
  return (
    <>
      <PanelHeader title="Scan with Gemini" />
      <div className="panel-body st-page">
        <div className={`card bk-state ${busy ? 'saving' : error ? 'failed' : key ? 'saved' : 'waiting'}`} role="status">
          <i aria-hidden="true">
            <Icon name={busy || (!key && !error) ? 'sync' : error ? 'close' : 'check'} size={24} />
          </i>
          <div>
            <h2>{busy ? 'Checking' : error ? 'Not working' : key ? 'Connected' : 'Not set up'}</h2>
            <p>{error || (key ? 'Gemini reads your scans when you are online.' : 'Until then, the phone reads scans by itself.')}</p>
          </div>
        </div>
        <Fold open={form} gap={20}>
          <div className="card bk-steps">
            <ol>
              <li>
                Open{' '}
                <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                  Google AI Studio
                </a>{' '}
                and sign in.
              </li>
              <li>Tap Create API key, then copy it. It's free and needs no card.</li>
              <li>Paste it here.</li>
            </ol>
          </div>
          <label className="field st-key">
            <span>Your key</span>
            <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Paste the key" autoComplete="off" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          </label>
        </Fold>
        <p className="st-text">The photos you scan go to Google, which may use them to improve its products on the free plan. The key stays on this phone and isn't part of the backup.</p>
        {key && (
          <button className="st-quiet" onClick={() => (setEditing(!editing), setError(''))}>
            {editing ? 'Cancel' : 'Change key'}
          </button>
        )}
        {key && !editing && (
          <button
            className="danger-btn"
            onClick={async () => {
              await setSetting('geminiKey', '')
              setKey('')
              setError('')
              toast('Key removed')
            }}
          >
            Remove key
          </button>
        )}
        <Cta>
          <button className="primary-btn" disabled={busy || (form && !typed.trim())} onClick={connect}>
            {busy ? 'Checking' : form ? 'Connect' : 'Check now'}
          </button>
        </Cta>
      </div>
    </>
  )
}

function HealthPage() {
  const nav = useNav()
  const [name, setName] = useState('')
  const [url, setUrl] = useState('')
  useEffect(() => {
    void getSetting<string>('stepsShortcut', 'Fitlog steps').then(setName)
    void getSetting<string>('scriptUrl', '').then(setUrl)
  }, [])
  return (
    <>
      <PanelHeader title="Apple Health" />
      <div className="panel-body st-page">
        <p className="st-text">An iPhone Shortcut sends your steps to your food sheet, and the app reads them from there. You set it up once, in about 10 minutes.</p>
        <div className="card st-steps">
          <Guide title="1. Add the script to your sheet">
            <p className="muted small">In the sheet on a computer: Extensions, Apps Script. Replace everything with this, save, then Deploy, New deployment, type Web app, Execute as Me, Who has access Anyone. Copy the Web app URL.</p>
            <button className="ghost-btn wide" onClick={() => copy(SCRIPT, 'Script')}>
              <Icon name="copy" size={16} /> Copy script
            </button>
          </Guide>
          <Guide title="2. Make the Shortcut">
            <p className="muted small">
              New shortcut named Fitlog steps: Find Health Samples (Type is Steps, Start Date is today), Calculate Statistics (Sum). Then Find Health Samples again (Type is Active Energy, Start Date is today), Calculate Statistics (Sum). Then URL: your Web app URL, then ?steps= and the first Sum, then &active= and the second Sum. Then Get Contents of URL. To also fix yesterday after midnight, add a second block: Date (Current Date), Adjust Date (Get Start of Day) as Today start, Adjust Date (Subtract 1 day from Today start) as Yesterday start, the same two Find Health Samples with Start Date is between Yesterday start and Today start, each with Calculate Statistics (Sum), Format Date (Yesterday start, custom yyyy-MM-dd), then Get Contents of URL with ?steps=, &active=, and &date= the formatted date. Then in Automation, add Time of Day automations (for example 1 PM, 6 PM and 10 PM) with Automation on.
            </p>
          </Guide>
        </div>
        <label className="field">
          <span>Shortcut name, used by Sync on Home</span>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Fitlog steps" />
        </label>
        <label className="field">
          <span>Web app URL, also used for backup and renames</span>
          <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/…/exec" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
        </label>
        <Cta>
          <button
            className="primary-btn"
            onClick={async () => {
              await setSetting('stepsShortcut', name.trim() || 'Fitlog steps')
              await setSetting('scriptUrl', url.trim())
              void backUp()
              toast('Saved')
              nav.pop()
            }}
          >
            Save
          </button>
        </Cta>
      </div>
    </>
  )
}

function Guide({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  return (
    <section>
      <button className="nu-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        <h3>{title}</h3>
        <Icon name="chevron-down" size={18} />
      </button>
      <Fold open={open}>{children}</Fold>
    </section>
  )
}

export function copy(text: string, what: string) {
  void navigator.clipboard.writeText(text).then(
    () => toast(`${what} copied`),
    () => toast('Copy failed'),
  )
}

const SOURCES = [
  ['Indian ingredients', 'Indian Food Composition Tables 2017', 'Offline'],
  ['Packaged foods', 'Open Food Facts', 'Online'],
  ['Generic foods', 'USDA FoodData Central', 'Online'],
]

function AboutData() {
  return (
    <SettingSheet title="Where food data comes from" body="Your own foods always come first in a search.">
      <ul className="es-rows">
        {SOURCES.map(([name, from, where]) => (
          <li key={name} className="es-row es-source">
            <span>
              <b>{name}</b>
              {from}
            </span>
            <em>{where}</em>
          </li>
        ))}
      </ul>
    </SettingSheet>
  )
}
