import { useEffect, useState } from 'react'
import { db, getSetting, setSetting, SYNCED_TABLES } from '../lib/db'
import { backUp, useBackupState } from '../lib/backup'
import SCRIPT from '../lib/fitlog-script.gs?raw'
import { useSetting } from '../lib/live'
import { copy } from './Settings'
import { Fold } from './motion'
import { Icon, PanelHeader, toast } from './ui'

/** Older than this without a successful backup is worth saying out loud. */
const LATE = 2 * 24 * 60 * 60 * 1000

/** The state of the backup in one or two words, for the row in Settings. */
export function useBackupWord() {
  const now = useBackupState()
  return { off: 'Not set up', waiting: '', saving: 'Saving', saved: 'On', old: 'Update script', failed: 'Not saving' }[now.is]
}

/** Says so when backups have been failing for days, because nobody opens this page to find out. */
export function useBackupWarning() {
  const now = useBackupState()
  const failed = now.is === 'failed'
  useEffect(() => {
    if (!failed) return
    void getSetting<{ failingSince?: number } | null>('backup', null).then((b) => {
      if (!b?.failingSince || Date.now() - b.failingSince < LATE || sessionStorage.getItem('backupWarned')) return
      sessionStorage.setItem('backupWarned', '1')
      toast('Backup has stopped. See Settings, Backup')
    })
  }, [failed])
}

export function BackupPage({ onScript }: { onScript: () => void }) {
  const now = useBackupState()
  const link = useSetting<{ at: number } | null>('backup', null)
  const url = useSetting('scriptUrl', '')
  const [typed, setTyped] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const editing = url === '' || typed != null
  const go = async (job: () => Promise<unknown>) => {
    setBusy(true)
    await job()
    setBusy(false)
  }
  const saving = busy || now.is === 'saving'
  const when = link?.at ? new Date(link.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : ''
  const [head, text] = {
    off: ['Only on this phone', 'If the app is removed, your diary goes with it.'],
    waiting: ['Checking', ''],
    saving: ['Saving', 'You can keep using the app.'],
    saved: ['Everything is saved', when && `Last change saved ${when}`],
    old: ['One step left', 'Your script needs the new version to save backups.'],
    failed: ['Not saving', now.is === 'failed' ? now.why : ''],
  }[now.is]

  return (
    <>
      <PanelHeader title="Backup" />
      <div className="panel-body st-page">
        <div className={`card bk-state ${now.is}`} role="status">
          <i aria-hidden="true">
            <Icon name={now.is === 'saved' ? 'check' : ['saving', 'waiting', 'old'].includes(now.is) ? 'sync' : 'close'} size={24} />
          </i>
          <div>
            <h2>{head}</h2>
            {text && <p>{text}</p>}
          </div>
        </div>

        <Fold open={now.is === 'old' && !editing} gap={20}>
          <div className="card bk-steps">
            <ol>
              <li>Copy the new script.</li>
              <li>In your food sheet on a computer, open Extensions, Apps Script. Replace everything with it and save.</li>
              <li>Deploy, Manage deployments, the pencil, Version: New version, Deploy. The link stays the same.</li>
            </ol>
            <button className="ghost-btn wide" onClick={() => copy(SCRIPT, 'Script')}>
              <Icon name="copy" size={16} /> Copy script
            </button>
          </div>
        </Fold>

        <Fold open={editing} gap={20}>
          <label className="field">
            <span>Web app URL from your Google script</span>
            <input className="input" value={typed ?? ''} onChange={(e) => setTyped(e.target.value)} placeholder="https://script.google.com/macros/s/…/exec" inputMode="url" autoCapitalize="off" autoCorrect="off" spellCheck={false} />
          </label>
        </Fold>

        <p className="st-text">
          {editing
            ? 'New phone or fresh install? Paste the same link as before and everything comes back. It is also inside your steps Shortcut.'
            : 'Every change goes to “Fitlog backup”, a sheet in your Google Drive that only you can open. Keep the script link to yourself: it can read the backup.'}
        </p>

        <button
          className="primary-btn"
          disabled={saving || (editing && !typed?.trim())}
          onClick={() =>
            go(async () => {
              if (editing) {
                await setSetting('scriptUrl', typed!.trim())
                setTyped(null)
              }
              await backUp()
            })
          }
        >
          {saving ? 'Saving' : editing ? 'Connect' : now.is === 'old' ? 'Check again' : now.is === 'failed' ? 'Try again' : 'Save now'}
        </button>
        {now.is === 'failed' && now.lostFile && !editing && (
          <button className="st-quiet" disabled={saving} onClick={() => go(() => backUp(true))}>
            Start a new backup file
          </button>
        )}
        {url === '' ? (
          <button className="st-quiet" onClick={onScript}>
            How to set up the script
          </button>
        ) : (
          <button className="st-quiet" onClick={() => setTyped(editing ? null : (url ?? ''))}>
            {editing ? 'Cancel' : 'Change link'}
          </button>
        )}

        <section className="st-group">
          <h2 className="label">Copy as a file</h2>
          <div className="card fl bk-file">
            <button className="row" onClick={() => void exportAll()}>
              <span className="row-title">Save a file</span>
            </button>
            <label className="row">
              <span className="row-title">Restore from a file</span>
              <input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => void importFile(e.target.files?.[0])} />
            </label>
          </div>
        </section>
      </div>
    </>
  )
}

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
    void backUp()
  } catch (e) {
    toast(e instanceof Error ? e.message : 'Import failed')
  }
}
