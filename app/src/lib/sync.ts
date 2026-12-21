import { db, getSetting, setSetting, setSyncHook, SYNCED_TABLES, type SyncedTable } from './db'

export interface SyncConfig {
  url: string // https://xxxx.supabase.co
  key: string // publishable / anon key
  secret: string // private passphrase checked by row level security
}

export type SyncStatus = { state: 'off' } | { state: 'idle'; at: number } | { state: 'syncing' } | { state: 'error'; message: string }

let status: SyncStatus = { state: 'off' }
const listeners = new Set<(s: SyncStatus) => void>()
function setStatus(s: SyncStatus) {
  status = s
  listeners.forEach((l) => l(s))
}
export function getSyncStatus() {
  return status
}
export function onSyncStatus(fn: (s: SyncStatus) => void) {
  listeners.add(fn)
  return () => {
    listeners.delete(fn)
  }
}

export async function getSyncConfig(): Promise<SyncConfig | null> {
  const c = await getSetting<SyncConfig | null>('sync', null)
  return c && c.url && c.key && c.secret ? c : null
}

function headers(c: SyncConfig): Record<string, string> {
  return {
    apikey: c.key,
    Authorization: `Bearer ${c.key}`,
    'x-fitlog-key': c.secret,
    'Content-Type': 'application/json',
  }
}

function base(c: SyncConfig) {
  return c.url.replace(/\/+$/, '') + '/rest/v1'
}

interface RemoteRow {
  id: string
  kind: SyncedTable
  data: { id: string; updatedAt?: number; [k: string]: unknown }
  deleted: boolean
  updated_at: string
}

async function push(c: SyncConfig) {
  for (const t of SYNCED_TABLES) {
    const table = db.table(t)
    const dirty = await table.where('dirty').equals(1).toArray()
    if (!dirty.length) continue
    for (let i = 0; i < dirty.length; i += 200) {
      const chunk = dirty.slice(i, i + 200)
      const body = chunk.map((r) => {
        const { dirty: _d, ...data } = r
        void _d
        return { id: `${t}:${r.id}`, kind: t, data, deleted: !!r.deleted }
      })
      const res = await fetch(`${base(c)}/fitlog_records?on_conflict=id`, {
        method: 'POST',
        headers: { ...headers(c), Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error(`Push failed (${res.status}): ${(await res.text()).slice(0, 200)}`)
      // Clear the flag only if the record was not edited again meanwhile.
      await db.transaction('rw', table, async () => {
        for (const r of chunk) {
          const cur = await table.get(r.id)
          if (cur && cur.updatedAt === r.updatedAt) await table.update(r.id, { dirty: 0 })
        }
      })
    }
  }
}

async function pull(c: SyncConfig) {
  let since = await getSetting<string>('sync.lastPull', '1970-01-01T00:00:00Z')
  for (;;) {
    const url = `${base(c)}/fitlog_records?select=*&updated_at=gt.${encodeURIComponent(since)}&order=updated_at.asc&limit=500`
    const res = await fetch(url, { headers: headers(c) })
    if (!res.ok) throw new Error(`Pull failed (${res.status}): ${(await res.text()).slice(0, 200)}`)
    const rows = (await res.json()) as RemoteRow[]
    if (!rows.length) break
    for (const row of rows) {
      if (!(SYNCED_TABLES as readonly string[]).includes(row.kind)) continue
      const table = db.table(row.kind)
      const data = { ...row.data, deleted: row.deleted || !!row.data.deleted, updatedAt: row.data.updatedAt ?? Date.parse(row.updated_at) }
      const local = await table.get(data.id)
      if (local && local.dirty === 1 && local.updatedAt > data.updatedAt) continue
      await table.put({ ...data, dirty: 0 })
    }
    since = rows[rows.length - 1].updated_at
    await setSetting('sync.lastPull', since)
    if (rows.length < 500) break
  }
}

let running: Promise<void> | null = null
let again = false

export async function syncNow(): Promise<void> {
  if (running) {
    again = true
    return running
  }
  running = (async () => {
    try {
      do {
        again = false
        const c = await getSyncConfig()
        if (!c) {
          setStatus({ state: 'off' })
          return
        }
        if (!navigator.onLine) {
          setStatus({ state: 'error', message: 'Offline' })
          return
        }
        setStatus({ state: 'syncing' })
        await push(c)
        await pull(c)
        setStatus({ state: 'idle', at: Date.now() })
      } while (again)
    } catch (e) {
      setStatus({ state: 'error', message: e instanceof Error ? e.message : String(e) })
    } finally {
      running = null
    }
  })()
  return running
}

let timer: ReturnType<typeof setTimeout> | undefined
export function initSync() {
  setSyncHook(() => {
    clearTimeout(timer)
    timer = setTimeout(() => void syncNow(), 1500)
  })
  void syncNow()
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void syncNow()
  })
  window.addEventListener('online', () => void syncNow())
}
