import { displayLocation } from './location.js'
import { noteError } from './errors.js'
import { defaultLabel } from './labels.js'
import { validHistory } from '../host/bridge.js'

// Persist the review index in this DSH client, not in the repository or a chat.
// Use read-modify-write transactions so separate windows cannot lose each other's notes.
export const keyOf = source => JSON.stringify([source.kind, source.key])
export const blank = () => ({ drafts: [], threads: [], batches: [], summary: '', revision: 0 })
export const uuid = () => crypto.randomUUID()
export const size = text => new TextEncoder().encode(text).length
export const summaryText = (text, n = 90) => text.length <= n ? text : text.slice(0, n - 16) + ' … ' + text.slice(-13)

export function storage(factory = globalThis.indexedDB, scope = 'test') {
  let database
  function connect() {
    return database ??= new Promise((resolve, reject) => {
      const q = factory.open('dsh.margin-notes.v1.' + scope, 1)
      q.onupgradeneeded = () => q.result.createObjectStore('reviews')
      q.onerror = () => reject(q.error)
      q.onsuccess = () => resolve(q.result)
    })
  }
  return {
    scope,
    // Read one legacy v1 row at a time. The inbox retains only summaries,
    // never a second copy of every selected document and unsent draft.
    async scan(visit) {
      const db = await connect()
      return new Promise((resolve, reject) => {
        const tx = db.transaction('reviews', 'readonly')
        const q = tx.objectStore('reviews').openCursor()
        q.onsuccess = () => {
          const cursor = q.result
          if (!cursor) return
          visit(cursor.key, cursor.value)
          cursor.continue()
        }
        tx.oncomplete = () => resolve()
        tx.onabort = () => reject(tx.error)
      })
    },
    async access(key, change) {
      const db = await connect()
      return new Promise((resolve, reject) => {
        const tx = db.transaction('reviews', change ? 'readwrite' : 'readonly')
        const table = tx.objectStore('reviews')
        const q = table.get(key)
        let row, failure
        q.onsuccess = () => {
          row = q.result ?? blank()
          try {
            if (change && change(row) !== false) {
              row.revision++
              table.put(row, key)
            }
          } catch (err) { failure = err; tx.abort() }
        }
        tx.oncomplete = () => resolve(row)
        tx.onabort = () => reject(failure ?? tx.error ?? noteError('saveError'))
      })
    },
    close() { database?.then(db => db.close(), () => {}) },
  }
}

export function marksFor(record) {
  const threads = record.threads.map(t => ({ id: t.id, selection: t.selection, resolved: t.resolved, unread: unreadKeys(t).length }))
  const drafts = record.drafts.filter(d => !d.threadId).map(d => ({ id: d.id, selection: d.selection, pending: true }))
  return [...threads, ...drafts].map((mark, i) => ({ ...mark, number: i + 1 }))
}

// Never infer permission from the draft or its thread. Only this submission’s
// explicit map may carry previous replies, keyed by the selected draft ID.
export function envelope(source, drafts, summary = '', histories, t = defaultLabel) {
  if (histories !== undefined && !(histories instanceof Map)) throw noteError('errConfirm')
  if (!drafts.length || drafts.length > 80) throw noteError('errCount')
  if (summary.length > 6000) throw noteError('errSummary')
  let total = size(summary)
  const items = drafts.map(({ id, text, selection }) => {
    if (!text.trim() || text.length > 6000) throw noteError('errNote')
    if (!selection.text.trim() || size(selection.text) > 1024 * 1024) throw noteError('errQuote')
    const item = {
      itemId: uuid(), text: text.trim(), quote: selection.text,
      location: selection.location ? displayLocation(t, selection) : '',
      label: source.kind === 'chat' ? t('sourceLabel') : source.label,
    }
    if (histories?.has(id)) {
      const history = histories.get(id)
      if (!id || !validHistory(history)) throw noteError('errHistory')
      item.history = history
    }
    total += Object.values(item).reduce((n, s) => n + size(s), 0)
    return item
  })
  if (total > 1.5 * 1024 * 1024) throw noteError('errBytes')
  return { reviewId: uuid(), items, summary: summary.trim() }
}

export function promptFor({ reviewId, items, summary }, budget, t = defaultLabel) {
  const intro = t('promptIntro', { id: reviewId, n: items.length })
  const hasHistory = items.some(item => item.history !== undefined)
  const instructions = hasHistory ? intro + ' ' + t('promptHistory') : intro
  const compact = hasHistory ? items.map(({ history, ...item }) =>
    history === undefined ? item : { ...item, historyLength: history.length }) : items
  const format = data => instructions + '\n' + JSON.stringify({ summary, items: data })
  if (items.some(item => item.history?.length <= 1024)) {
    const direct = format(items.map((item, i) => item.history?.length <= 1024
      ? { ...item, history: JSON.parse(item.history) } : compact[i]))
    if (direct.length <= budget) return direct
  }
  const paged = format(compact)
  if (paged.length <= budget) return paged
  const indexed = instructions + ' ' + t('promptIndex')
  const outline = indexed + '\n' + JSON.stringify({ summary, items: compact.map(({ quote: _quote, ...item }) => item) })
  if (outline.length <= budget) return outline
  if (indexed.length <= budget) return indexed
  throw noteError('errBudget')
}

export function putDraft(record, draft) {
  const i = record.drafts.findIndex(d => d.id === draft.id)
  if (i < 0) record.drafts.push(draft)
  else {
    if (record.drafts[i].pending) throw noteError('errDraftPending')
    record.drafts[i] = draft
  }
}

export function commit(record, batch, review) {
  for (const [i, item] of review.items.entries()) {
    const d = record.drafts.find(d => d.id === batch.draftIds[i] && d.pending === batch.id)
    if (!d) throw noteError('errDraftLost')
    let thread = record.threads.find(t => t.id === d.threadId)
    if (!thread) {
      thread = { id: d.id, selection: d.selection, resolved: false, entries: [] }
      record.threads.push(thread)
    }
    const entry = { itemId: item.itemId, text: item.text, batchId: batch.id, replies: [] }
    if (item.history) entry.historyCount = JSON.parse(item.history).length
    thread.entries.push(entry)
  }
  record.drafts = record.drafts.filter(d => d.pending !== batch.id)
  batch.state = 'waiting'
}

export const entriesOf = (record, id) => record.threads.flatMap(t => t.entries.filter(e => e.batchId === id))

export function receive(record, id, result, outcome) {
  const batch = record.batches.find(b => b.id === id)
  if (!batch || batch.revoked) return false
  const entries = entriesOf(record, id)
  const before = JSON.stringify([batch, entries])
  for (const entry of entries) {
    const replies = result.replies.filter(r => r.itemId === entry.itemId)
    // Host replies are append-only. A late poll must never roll back a read
    // receipt, remove a newer reply or count a replay twice.
    if (replies.length) {
      const fallback = entry.replies.find(r => r.fallback)
      const known = new Map(entry.replies.filter(r => !r.fallback).map(r => [r.replyId, r]))
      for (const r of replies) {
        if (known.has(r.replyId)) continue
        known.set(r.replyId, { ...r, read: fallback?.body === r.body ? fallback.read : false,
          createdAt: r.createdAt ?? Date.now() })
      }
      entry.replies = [...known.values()]
    }
    const progress = result.progress.find(p => p.itemId === entry.itemId)
    if (progress) entry.progress = progress
  }
  if (entries.length === 1 && !entries[0].replies.length && outcome?.status === 'completed' && outcome.body?.trim()) {
    entries[0].replies = [{ body: outcome.body, fallback: true, read: false, createdAt: Date.now() }]
  }
  if (entries.length && entries.every(e => e.replies.length)) batch.state = 'answered'
  else if (outcome) batch.state = outcome.status === 'failed' ? 'failed' : 'verify'
  return before !== JSON.stringify([batch, entries])
}

// Only reply ids rendered by this user action can be acknowledged. Replies
// arriving in the same transaction window stay unread, even on a resolved thread.
export const replyKey = (entry, reply) => entry.itemId + '/' + (reply.replyId || 'final')
export const isUnread = (thread, reply) => !(reply.read ?? thread.resolved)
export function unreadKeys(thread) {
  return thread.entries.flatMap(e => e.replies.filter(r => isUnread(thread, r)).map(r => replyKey(e, r)))
}
export const unreadCount = record => record.threads.reduce((n, t) => n + unreadKeys(t).length, 0)

export function acknowledge(row, threadId, keys, resolved) {
  const thread = row.threads.find(t => t.id === threadId)
  if (!thread) throw noteError('errThread')
  if (resolved && row.drafts.some(d => d.threadId === threadId && d.pending)) {
    throw noteError('errPending')
  }
  const seen = new Set(keys)
  let changed = false
  for (const entry of thread.entries) for (const reply of entry.replies) {
    if ((seen.has(replyKey(entry, reply)) && !reply.read) ||
        (reply.read === undefined && thread.resolved)) {
      reply.read = true
      changed = true
    }
  }
  if (typeof resolved === 'boolean' && thread.resolved !== resolved) {
    thread.resolved = resolved
    changed = true
  }
  return changed
}
