import { useSyncExternalStore } from 'react'
import { db, getSetting, setSetting, SYNCED_TABLES, whenSaved } from './db'

/**
 * Backup to the user's own Google Drive, through the Apps Script web app that also receives steps.
 * Every change is sent a few seconds after it is made. A fresh install that is given the same link gets everything back.
 */

export type BackupState =
  | { is: 'off' }
  | { is: 'waiting' }
  | { is: 'saving' }
  | { is: 'saved' }
  /** The script in the sheet is from before backups existed. */
  | { is: 'old' }
  | { is: 'failed'; why: string; lostFile?: boolean }

/** What this phone knows about its backup. */
interface Link {
  url: string
  /** The backup file it saved to. A different one means everything has to be sent again. */
  file: string
  /** Last time everything here was in the backup. */
  at: number
  checked: number
  failingSince?: number
}

interface Rec {
  id: string
  updatedAt: number
  dirty?: number
  [k: string]: unknown
}

type Answer = { file: string; total: number; rows?: string[] }

/** Settings worth keeping. The script link itself is what a fresh install is given. */
const KEPT = ['sheetUrl', 'stepsShortcut']
const CHUNK = 200
const PAGE = 1000

let state: BackupState = { is: 'waiting' }
const watchers = new Set<() => void>()
function set(next: BackupState) {
  state = next
  watchers.forEach((w) => w())
}
export const useBackupState = () =>
  useSyncExternalStore(
    (w) => {
      watchers.add(w)
      return () => watchers.delete(w)
    },
    () => state,
  )

class OldScript extends Error {}

async function ask(url: string, init: RequestInit & { query?: string }): Promise<Answer> {
  const { query, ...rest } = init
  let text: string
  try {
    const res = await fetch(query ? `${url}${url.includes('?') ? '&' : '?'}${query}` : url, { ...rest, cache: 'no-store', signal: AbortSignal.timeout(60000) })
    text = await res.text()
  } catch {
    throw new Error(navigator.onLine ? 'Google did not answer. Check the link and that access is set to Anyone.' : 'No internet.')
  }
  if (text.trim() === 'No steps') throw new OldScript()
  let answer: Answer & { error?: string }
  try {
    answer = JSON.parse(text)
  } catch {
    throw new Error('That link did not answer like the Fitlog script. Check that it ends in /exec.')
  }
  if (answer.error) throw new Error(answer.error)
  return answer
}

const read = (url: string, from: number, count: number) => ask(url, { query: `action=backup&from=${from}&count=${count}` })
/** Plain text, because Apps Script can't answer the permission check a browser sends before JSON. */
const write = (url: string, rows: unknown[], startOver?: boolean) => {
  const body = JSON.stringify({ rows, startOver })
  // Small ones are allowed to finish after the app is closed.
  return ask(url, { method: 'POST', body, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, keepalive: body.length < 30000 })
}

/** One row of the backup: its key, when it changed, and the item itself. */
function rowFor(table: string, item: Rec) {
  const rec = { ...item }
  delete rec.dirty
  return [`${table}:${rec.id}`, rec.updatedAt, JSON.stringify({ table, rec })]
}

async function keptSettings() {
  return (await db.settings.bulkGet(KEPT)).filter((s) => !!s && !!s.value).map((s) => ({ id: s!.key, value: s!.value, updatedAt: 0 }))
}

async function countHere() {
  const n = await Promise.all(SYNCED_TABLES.map((t) => db.table(t).count()))
  return n.reduce((a, b) => a + b, 0)
}

async function resendAll() {
  for (const t of SYNCED_TABLES) await db.table(t).toCollection().modify({ dirty: 1 })
  await setSetting('backup.settings', '')
}

/**
 * First contact between this phone and a backup: bring in what the backup has, then mark whatever it lacks to be sent.
 * The newer copy of an item wins, except items that come from the food sheet: a fresh install has just made
 * those anew, without the changes made to them in the app.
 */
async function join(url: string): Promise<{ file: string; restored: number }> {
  const got = new Map<string, Map<string, Rec>>()
  let file = ''
  let settings = 0
  for (let from = 0; ; from += PAGE) {
    const page = await read(url, from, PAGE)
    file = page.file
    for (const text of page.rows ?? []) {
      const { table, rec } = JSON.parse(text) as { table: string; rec: Rec }
      if (!got.has(table)) got.set(table, new Map())
      got.get(table)!.set(rec.id, rec)
    }
    if (from + PAGE >= page.total) break
  }
  for (const s of got.get('settings')?.values() ?? []) {
    if (KEPT.includes(s.id) && !(await getSetting(s.id, ''))) {
      await setSetting(s.id, s.value)
      settings++
    }
  }
  let restored = 0
  for (const t of SYNCED_TABLES) {
    const table = db.table<Rec, string>(t)
    const there = got.get(t) ?? new Map<string, Rec>()
    await db.transaction('rw', table, async () => {
      const here = new Map((await table.toArray()).map((r) => [r.id, r]))
      const next: Rec[] = []
      for (const r of there.values()) {
        const mine = here.get(r.id)
        const fromSheet = t === 'steps' || /^sheet(meal|log)?:/.test(r.id)
        if (mine && !fromSheet && mine.updatedAt > r.updatedAt) continue
        if (!mine && !r.deleted) restored++
        next.push({ ...r, dirty: 0 })
        here.delete(r.id)
      }
      for (const r of here.values()) next.push({ ...r, dirty: 1 })
      await table.bulkPut(next)
    })
  }
  await setSetting('backup.settings', '')
  return { file, restored: restored + settings }
}

async function send(url: string, link: Link, startOver?: boolean) {
  let first = !!startOver
  const post = async (rows: unknown[]) => {
    const a = await write(url, rows, first)
    first = false
    // The file changed under us: what was sent before is not in it.
    if (link.file && a.file !== link.file) {
      link.file = a.file
      await resendAll()
      return false
    }
    link.file = a.file
    return true
  }
  const settings = await keptSettings()
  const asText = JSON.stringify(settings)
  if (startOver || (asText !== (await getSetting('backup.settings', '')) && settings.length)) {
    if (!(await post(settings.map((s) => rowFor('settings', s))))) return send(url, link)
    await setSetting('backup.settings', asText)
  }
  for (const t of SYNCED_TABLES) {
    const table = db.table<Rec, string>(t)
    for (;;) {
      const some = await table.where('dirty').equals(1).limit(CHUNK).toArray()
      if (!some.length) break
      if (!(await post(some.map((r) => rowFor(t, r))))) return send(url, link)
      await db.transaction('rw', table, async () => {
        const now = await table.bulkGet(some.map((r) => r.id))
        // Changed again while it was being sent: that change still has to go.
        await table.bulkPut(now.filter((r, i): r is Rec => !!r && r.updatedAt === some[i].updatedAt).map((r) => ({ ...r, dirty: 0 })))
      })
    }
  }
}

const DAY = 24 * 60 * 60 * 1000
let running: Promise<void> | null = null
let again = false

async function run(startOver?: boolean) {
  const url = (await getSetting('scriptUrl', '')).trim()
  if (!url) return set({ is: 'off' })
  let link = await getSetting<Link | null>('backup', null)
  try {
    if (startOver) {
      await resendAll()
      link = { url, file: '', at: 0, checked: Date.now() }
    } else if (link?.url !== url) {
      set({ is: 'saving' })
      const { file, restored } = await join(url)
      link = { url, file, at: 0, checked: Date.now() }
      if (restored) onRestored(restored)
    } else if (Date.now() - link.checked > DAY) {
      // Once a day, make sure the backup still holds at least what is here.
      const { file, total } = await read(url, 0, 0)
      if (file !== link.file || total < (await countHere())) await resendAll()
      link = { ...link, file, checked: Date.now() }
    }
    const dirty = (await Promise.all(SYNCED_TABLES.map((t) => db.table(t).where('dirty').equals(1).count()))).some(Boolean)
    if (dirty || startOver) set({ is: 'saving' })
    await send(url, link, startOver)
    await setSetting('backup', { ...link, at: dirty || !link.at ? Date.now() : link.at, failingSince: undefined })
    set({ is: 'saved' })
  } catch (e) {
    if (e instanceof OldScript) return set({ is: 'old' })
    const said = e instanceof Error ? e.message : String(e)
    const lostFile = /openById|permission|not found|missing/i.test(said)
    set({ is: 'failed', why: lostFile ? 'The backup file in your Drive can’t be opened. If you deleted it, start a new one.' : said, lostFile })
    if (link && navigator.onLine) await setSetting('backup', { ...link, failingSince: link.failingSince ?? Date.now() })
  }
}

/** Send what changed. Safe to call any time: calls made while one runs become one more run after it. */
export function backUp(startOver?: boolean): Promise<void> {
  if (running && !startOver) {
    again = true
    return running
  }
  const before = running ?? Promise.resolve()
  const mine: Promise<void> = before.then(async () => {
    let over = startOver
    do {
      again = false
      await run(over)
      over = false
    } while (again)
    if (running === mine) running = null
  })
  running = mine
  return mine
}

let onRestored: (items: number) => void = () => {}
/** Told when a backup has filled this phone. */
export const whenRestored = (fn: (items: number) => void) => {
  onRestored = fn
}

export function initBackup() {
  let timer = 0
  const soon = (ms: number) => {
    window.clearTimeout(timer)
    timer = window.setTimeout(() => void backUp(), ms)
  }
  whenSaved(() => soon(4000))
  soon(2500)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') soon(2500)
    // Leaving the app: send now what was still waiting.
    else if (state.is === 'saved' || state.is === 'waiting') void backUp()
  })
  window.addEventListener('online', () => soon(500))
  window.setInterval(() => {
    if (state.is === 'failed' && document.visibilityState === 'visible') void backUp()
  }, 60 * 1000)
}
