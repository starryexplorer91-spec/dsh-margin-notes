import { defaultLabel } from './labels.js'
import { keyOf, summaryText, unreadKeys, isUnread } from './records.js'

// Source identities are local IndexedDB keys. Never use the recipient as the
// origin of a discussion, or send the source path or chat title to the Host.
export function sourceFor(key) {
  const [kind, id] = JSON.parse(key)
  if (kind === 'chat') return { kind, key: id, sessionId: id, label: defaultLabel('sourceLabel') }
  return { kind, key: id, path: id, label: id.split(/[\\/]/).pop() }
}

export function summarize(source, row) {
  const batches = new Map(row.batches.map(b => [b.id, b]))
  const counts = new Map()
  const items = row.threads.map(thread => {
    let current = thread.entries.at(-1), latest, time = 0
    for (const entry of thread.entries) {
      const id = entry.batchId
      for (const r of entry.replies) {
        if (!r.fallback) counts.set(id, (counts.get(id) || 0) + 1)
        const at = r.createdAt ?? batches.get(id)?.createdAt ?? 0
        if (!latest || (isUnread(thread, r) !== isUnread(thread, latest) ? isUnread(thread, r) : at >= time)) {
          latest = r; time = at; current = entry
        }
      }
    }
    const last = thread.entries.at(-1)
    // A pending follow-up is more relevant than the preceding answer, unless
    // that earlier answer still needs the reader’s attention.
    if (!last.replies.length && latest && !isUnread(thread, latest)) {
      current = last; latest = undefined; time = 0
    }
    const batch = batches.get(current.batchId)
    return { source, id: thread.id, resolved: thread.resolved, unread: unreadKeys(thread),
      waiting: !latest && !batch?.revoked && batch?.state === 'waiting',
      agent: batch?.agent, time: time || batch?.createdAt || 0,
      text: summaryText(current.text, 76), quote: summaryText(thread.selection.text, 58),
      reply: latest && summaryText(latest.body, 144) }
  })
  const checks = row.batches.filter(b => b.sessionId && !b.revoked &&
    !['preparing','submitting'].includes(b.state) && Date.now() - b.createdAt < 30 * 86400000)
    .map(b => ({ source, id: b.id, sessionId: b.sessionId, count: counts.get(b.id) || 0 }))
  return { items, checks, revision: row.revision }
}

export function bodyInView(bounds, body, panel = bounds, viewport = bounds) {
  // At least one full line of reply text, not just the author or padding.
  // The outer panel can itself scroll on a very short screen.
  const height = body.bottom - body.top
  const bottom = Math.min(body.bottom, bounds.bottom, panel.bottom, viewport.bottom)
  const top = Math.max(body.top, bounds.top, panel.top, viewport.top)
  return height > 0 && bottom - top >= Math.min(height, 21)
}

export function createInbox(emit, bridge, refresh) {
  const index = new Map()
  let snapshot = { items: [], unread: 0, loading: true }
  let timer, stopped = false, scanning, syncing
  function publish(fields) {
    if (stopped) return
    const items = Array.from(index.values()).flatMap(v => v.items).sort((a, b) => b.time - a.time)
    snapshot = { ...snapshot, items, unread: items.reduce((n, item) => n + item.unread.length, 0), ...fields }
    emit()
  }
  function remember(source, row, scanning = false) {
    const key = keyOf(source)
    if (stopped || index.get(key)?.revision >= row.revision) return
    const next = summarize(source, row)
    index.set(key, next)
    if (!scanning && next.items.length) publish()
  }
  // One compact, owner-only check for up to 128 known batches. This also
  // catches additional replies after a first reply, a reload or a closed file.
  // Never retain, resume or submit to a session to update the badge.
  async function sync() {
    if (stopped || !bridge.updates) return
    const checks = Array.from(index.values()).flatMap(v => v.checks)
    for (let i = 0; !stopped && i < checks.length; i += 128) {
      const page = checks.slice(i, i + 128)
      const ids = new Set(await bridge.updates(page))
      for (const b of page) {
        if (stopped) return
        if (ids.has(b.id)) await refresh(b.source, b)
      }
    }
  }
  const visible = () => !globalThis.document?.hidden
  async function check() {
    if (stopped || !visible()) return
    if (syncing) return syncing
    clearTimeout(timer)
    syncing = sync().then(() => {
      if (snapshot.offline) publish({ offline: false })
    }, () => { if (!snapshot.offline) publish({ offline: true }) }).finally(() => {
      syncing = null
      if (!stopped && visible() && bridge.updates) timer = setTimeout(check, 20000)
    })
    return syncing
  }
  async function start(getDB) {
    if (stopped) return
    if (scanning) return scanning
    scanning = (async () => {
      try {
        const db = await getDB()
        await db.scan((key, row) => remember(sourceFor(key), row, true))
        if (stopped) return
        publish({ loading: false, error: false })
        globalThis.document?.addEventListener('visibilitychange', check)
        await check()
      } catch {
        scanning = null
        publish({ loading: false, error: true })
      }
    })()
    return scanning
  }
  return { start, check, remember, snapshot: () => snapshot, revision: key => index.get(key)?.revision,
    dispose() {
      stopped = true
      clearTimeout(timer)
      globalThis.document?.removeEventListener('visibilitychange', check)
      index.clear()
    } }
}
