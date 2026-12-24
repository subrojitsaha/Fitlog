import { useEffect, useState, type ReactNode } from 'react'
import { db, DEFAULT_GOALS, getSetting, save, setSetting, SYNCED_TABLES, type Goals } from '../lib/db'
import { syncNow } from '../lib/sync'
import { useLive, useSetting } from '../lib/live'
import { useGoals } from '../lib/stats'
import { syncSheet } from '../lib/sheet'
import { AmountField } from './AmountField'
import { Fold } from './motion'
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
      </Group>
      <Group title="Your data">
        <Row title="Backup" onOpen={() => nav.push(<BackupSheet />, { sheet: true })} />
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
        <p className={`st-note${total === 100 ? '' : ' bad'}`} role="status">
          {total === 100 ? 'Share of your calories. The grams follow.' : `These add up to ${total}%. Make it 100% to save.`}
        </p>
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
    <div className="sheet-body st-sheet">
      <h2>{title}</h2>
      {body && <p>{body}</p>}
      {children}
    </div>
  )
}

function SheetPage({ link, checked }: { link: string; checked: number }) {
  const [saved, setSaved] = useState(link)
  const [url, setUrl] = useState(link)
  const [editing, setEditing] = useState(false)
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const [last, setLast] = useState(checked)
  async function pull() {
    setBusy(true)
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
      setMsg(e instanceof Error ? e.message : String(e))
    }
    setBusy(false)
  }
  const form = editing || saved === ''
  return (
    <>
      <PanelHeader title="Food sheet" />
      <div className="panel-body st-page">
        <p className="st-text">Foods in your Google Sheet show up in My foods, and its Log tab fills your diary. The app checks it by itself while it's open.</p>
        <Fold open={form} gap={20}>
          <label className="field">
            <span>Sheet link</span>
            <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/…" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          </label>
        </Fold>
        {(msg || (last > 0 && !form)) && (
          <p className="st-note" role="status">
            {msg || `Last checked ${new Date(last).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}`}
          </p>
        )}
        <button className="primary-btn" disabled={!url.trim() || busy} onClick={pull}>
          {busy ? 'Checking' : form ? 'Save and connect' : 'Check now'}
        </button>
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
      </div>
    </>
  )
}

const STEPS_SCRIPT = `// Fitlog: receives steps from the Apple Health Shortcut, and food renames from the app.
function num(v) {
  var n = Math.round(parseFloat(String(v || '').replace(/[^0-9.]/g, '')));
  return isFinite(n) ? n : null;
}
function same(a, b) {
  return String(a).trim().toLowerCase() === String(b).trim().toLowerCase();
}
function renameIn(sh, nameCol, from, to) {
  if (!sh || sh.getLastRow() < 2) return 0;
  var r = sh.getRange(2, nameCol, sh.getLastRow() - 1, 2);
  var v = r.getValues();
  var n = 0;
  for (var i = 0; i < v.length; i++) {
    if (same(v[i][0], from.name) && same(v[i][1], from.brand)) {
      v[i][0] = to.name;
      v[i][1] = to.brand;
      n++;
    }
  }
  if (n) r.setValues(v);
  return n;
}
function rename(p) {
  var ss = SpreadsheetApp.getActive();
  var from = { name: p.name || '', brand: p.brand || '' };
  var to = { name: p.newName || '', brand: p.newBrand || '' };
  if (!from.name || !to.name) return ContentService.createTextOutput('Missing name');
  var n = renameIn(ss.getSheetByName('Foods'), 1, from, to);
  if (!n) return ContentService.createTextOutput('Not found');
  renameIn(ss.getSheetByName('Meals'), 2, from, to);
  renameIn(ss.getSheetByName('Log'), 4, from, to);
  return ContentService.createTextOutput('Renamed ' + n);
}
function doGet(e) {
  var p = e.parameter;
  if (p.action === 'rename') return rename(p);
  var steps = num(p.steps);
  var active = num(p.active);
  if (steps === null) return ContentService.createTextOutput('No steps');
  var day = p.date || Utilities.formatDate(new Date(), 'Asia/Kolkata', 'yyyy-MM-dd');
  var sh = SpreadsheetApp.getActive().getSheetByName('Steps');
  if (sh.getRange(1, 3).getValue() === '') sh.getRange(1, 3).setValue('Active');
  var rows = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).getDisplayValues();
  var msg = day + ': ' + steps + ' steps' + (active === null ? '' : ', ' + active + ' active cal');
  for (var i = 1; i < rows.length; i++) {
    if (rows[i][0] === day) {
      sh.getRange(i + 1, 2).setValue(steps);
      if (active !== null) sh.getRange(i + 1, 3).setValue(active);
      return ContentService.createTextOutput('Updated ' + msg);
    }
  }
  sh.appendRow(active === null ? [day, steps] : [day, steps, active]);
  return ContentService.createTextOutput('Added ' + msg);
}`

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
            <button className="ghost-btn wide" onClick={() => copy(STEPS_SCRIPT, 'Script')}>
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
          <span>Web app URL, so renames update your sheet</span>
          <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://script.google.com/macros/s/…/exec" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
        </label>
        <button
          className="primary-btn"
          onClick={async () => {
            await setSetting('stepsShortcut', name.trim() || 'Fitlog steps')
            await setSetting('scriptUrl', url.trim())
            toast('Saved')
            nav.pop()
          }}
        >
          Save
        </button>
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

function copy(text: string, what: string) {
  void navigator.clipboard.writeText(text).then(
    () => toast(`${what} copied`),
    () => toast('Copy failed'),
  )
}

function BackupSheet() {
  const nav = useNav()
  async function exportAll() {
    const out: Record<string, unknown[]> = {}
    for (const t of SYNCED_TABLES) out[t] = await db.table(t).toArray()
    const blob = new Blob([JSON.stringify({ app: 'fitlog', version: 1, exportedAt: new Date().toISOString(), data: out })], { type: 'application/json' })
    const file = new File([blob], `fitlog-backup-${new Date().toISOString().slice(0, 10)}.json`, { type: 'application/json' })
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] }).catch(() => {})
    } else {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(blob)
      a.download = file.name
      a.click()
    }
  }
  async function importFile(f: File | undefined) {
    if (!f) return
    try {
      const json = JSON.parse(await f.text())
      if (json.app !== 'fitlog' && json.app !== 'mypal') throw new Error('Not a Fitlog backup')
      for (const t of SYNCED_TABLES) {
        const rows = (json.data?.[t] ?? []) as { updatedAt: number }[]
        await db.table(t).bulkPut(rows.map((r) => ({ ...r, dirty: 1 })))
      }
      toast('Backup restored')
      void syncNow()
      nav.pop()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Import failed')
    }
  }
  return (
    <SettingSheet title="Backup" body="Save everything as a file, for example to iCloud Drive. Restoring adds a backup's contents to this phone and replaces matching items.">
      <button className="primary-btn" onClick={exportAll}>
        Save a backup
      </button>
      <label className="st-quiet">
        Restore from a file
        <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void importFile(e.target.files?.[0])} />
      </label>
    </SettingSheet>
  )
}

function AboutData() {
  return (
    <SettingSheet
      title="Where food data comes from"
      body="Your own foods come first. Indian ingredients come from IFCT 2017 (National Institute of Nutrition) and work offline. Packaged products come from Open Food Facts and generic foods from USDA FoodData Central, both searched online."
    />
  )
}
