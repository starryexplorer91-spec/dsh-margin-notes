import { noteError } from './errors.js'
import { acknowledge, blank, commit, envelope, keyOf, promptFor, receive, storage } from './records.js'
import { createInbox, sourceFor } from './inbox.js'
import { checkHistory } from './context.js'
import { gitReader } from './git.js'
import { defaultLabel } from './labels.js'

export function createController(transport, bridge, db) {
  const cache = new Map(), tracking = new Map(), listeners = new Set(), sending = new Set()
  let panel = null, notice = '', timeout, stopped = false
  let broadcast, opening
  async function open() {
    const scope = await bridge.profile()
    if (stopped) throw noteError('errDisabled')
    db = storage(globalThis.indexedDB, scope)
    if (typeof BroadcastChannel !== 'undefined') {
      broadcast = new BroadcastChannel('dsh.margin-notes.v1.' + scope)
      broadcast.onmessage = receiveChange
    }
  }
  const emit = () => { if (!stopped) for (const fn of listeners) fn() }
  const subscribe = fn => { listeners.add(fn); return () => listeners.delete(fn) }
  const report = message => {
    notice = message
    emit()
    clearTimeout(timeout)
    timeout = setTimeout(() => { notice = ''; emit() }, 3600)
  }
  function show(next) { panel = next; emit() }
  const views = new Set()
  const inbox = createInbox(emit, bridge, (source, batch) => refresh(source, batch, undefined, false))
  async function connect() {
    if (!db) await (opening ??= open().finally(() => { opening = null }))
    if (stopped) throw noteError('errDisabled')
    return db
  }
  const empty = blank()
  function record(source) { return cache.get(keyOf(source)) || empty }
  async function change(source, fn, retain = true) {
    const key = keyOf(source)
    const row = await (await connect()).access(key, fn)
    if (stopped) return row
    const updated = (retain || cache.has(key)) && (!cache.has(key) || row.revision > cache.get(key).revision)
    const known = inbox.revision(key) ?? -1
    if (updated) {
      cache.set(key, row)
    }
    inbox.remember(source, row)
    if (updated) emit()
    if (fn && row.revision > known) broadcast?.postMessage?.({ key, revision: row.revision })
    return row
  }
  async function load(source) {
    try {
      const row = await change(source)
      for (const batch of row.batches) {
        if (batch.state === 'waiting' && !batch.revoked) watch(source, batch)
      }
    } catch { report(app.t('loadError')) }
  }
  function receiveChange({ data }) {
    if (!stopped && (inbox.revision(data.key) ?? -1) < data.revision) {
      void change(sourceFor(data.key), undefined, false).catch(() => {})
    }
  }

  // IndexedDB cannot hold a transaction across the network boundary. Keep
  // recover/revoke out of the submit window, including in a second tab; the
  // browser releases this lock if its page closes. Never queue a retry.
  async function exclusive(source, task) {
    const key = keyOf(source)
    const busy = () => noteError('errBusy')
    if (sending.has(key)) throw busy()
    sending.add(key)
    try {
      if (!globalThis.navigator?.locks || !globalThis.crypto?.subtle) return await task()
      const scope = (await connect()).scope
      const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify([scope, key])))
      const name = 'dsh.margin-notes.v1.' + new Uint8Array(hash).join('.')
      return await navigator.locks.request(name, { ifAvailable: true }, lock => {
        if (!lock) throw busy()
        return task()
      })
    } finally { sending.delete(key) }
  }

  // Persist once before the network boundary. A crash cannot turn a previously
  // submitted draft back into a sendable one. Never replay a prompt on reload.
  async function submit({ source, sessionId, target, drafts, summary, grouped, permit }) {
    const histories = checkHistory(permit, record(source), source, drafts, target, sessionId)
    const review = envelope(source, drafts, summary, histories, app.t)
    const id = review.reviewId
    const draftIds = drafts.map(d => d.id)
    let reserved = false, recipient, prepared = false, authorized = false, issued = false, requestId
    try {
      await change(source, row => {
        checkHistory(permit, row, source, drafts, target, sessionId)
        for (const draft of drafts) {
          const current = row.drafts.find(d => d.id === draft.id)
          if (current?.threadId && row.threads.find(t => t.id === current.threadId)?.resolved !== false) {
            throw noteError('errResolved')
          }
          if (!current || current.pending || current.text !== draft.text || current.threadId !== draft.threadId ||
            current.selection.text !== draft.selection.text)
            throw noteError('errDraft')
          current.pending = id
        }
        row.batches.push({ id, draftIds, createdAt: Date.now(), state: 'preparing' })
      })
      reserved = true
      recipient = await transport.prepare(target, sessionId)
      prepared = true
      if (permit && target !== 'temporary' && recipient !== (target === 'current' ? sessionId : target)) {
        throw noteError('errRecipient')
      }
      const restricted = target === 'temporary' || transport.isReviewer(recipient)
      const agent = restricted ? app.t('temporary') : transport.targets(sessionId).find(t => t.id === recipient)?.label || recipient
      const prompt = promptFor(review, transport.budget(recipient), app.t)
      await change(source, row => {
        const batch = row.batches.find(b => b.id === id)
        if (!batch || batch.revoked) throw noteError('errCancelled')
        checkHistory(permit, row, source, drafts, target, sessionId)
        Object.assign(batch, { sessionId: recipient, agent, restricted, summary, state: 'submitting' })
      })
      authorized = true
      await bridge.submit(recipient, review, { restricted })
      const ledger = await change(source)
      const current = ledger.batches.find(b => b.id === id)
      if (stopped || current?.state !== 'submitting' || current.revoked || current.sessionId !== recipient ||
          !draftIds.every(k => ledger.drafts.some(d => d.id === k && d.pending === id))) {
        throw noteError('errCancelled')
      }
      checkHistory(permit, ledger, source, drafts, target, sessionId)
      let uncertain = false
      try {
        prepared = false // send takes over the lifetime of this reservation
        requestId = await transport.send(recipient, prompt, rid => { requestId = rid })
        issued = true
      } catch (error) {
        if (!error.uncertain) throw error
        issued = true
        uncertain = true
      }
      const row = await change(source, row => {
        const batch = row.batches.find(b => b.id === id)
        commit(row, batch, review)
        Object.assign(batch, { requestId, uncertain })
        if (grouped && row.summary === summary) row.summary = ''
      })
      watch(source, row.batches.find(b => b.id === id))
      report(app.t(uncertain ? 'unconfirmed' : 'sent', { n: drafts.length, name: restricted ? app.t('temporary') : agent }))
    } catch (error) {
      if (issued) throw noteError('errPossible')
      if (reserved) {
        if (authorized) {
          try { await bridge.revoke(recipient, id) }
          catch (cleanupError) {
            // Lost submit + lost revoke: retain the receipt for manual repair.
            if (cleanupError.code !== 'margin-notes/unavailable') throw noteError('errAccess')
          }
        }
        await release(source, id)
      }
      throw error
    } finally {
      if (prepared) transport.discard?.(recipient)
    }
  }
  function release(source, id) {
    return change(source, row => {
      row.batches = row.batches.filter(b => b.id !== id)
      for (const d of row.drafts) if (d.pending === id) delete d.pending
    })
  }
  async function refresh(source, batch, outcome, retain = true) {
    const result = await bridge.poll(batch.sessionId, batch.id)
    const row = await change(source, row => receive(row, batch.id, result, outcome), retain)
    return row.batches.find(b => b.id === batch.id)
  }
  function watch(source, batch) {
    if (stopped || tracking.has(batch.id)) return
    let closed, timer, unwatch, outcome, attempts = 0, reading = false
    function stop() {
      if (closed) return
      closed = true
      tracking.delete(batch.id)
      clearTimeout(timer)
      unwatch?.()
    }
    async function tick() {
      if (closed || reading) return
      reading = true
      const final = outcome
      try {
        const updated = await refresh(source, batch, final)
        if (closed || !updated || updated.revoked || updated.state !== 'waiting') return stop()
      } catch (error) {
        if (error.code === 'margin-notes/unavailable') {
          await change(source, row => {
            const b = row.batches.find(b => b.id === batch.id)
            if (b) b.state = 'verify'
          }).catch(() => {})
          return stop()
        }
      } finally { reading = false }
      if (!closed && ++attempts < 90) {
        clearTimeout(timer)
        timer = setTimeout(tick, outcome && !final ? 0 : Math.min(15000, 1400 * attempts))
      } else stop()
    }
    tracking.set(batch.id, stop)
    if (batch.requestId) unwatch = transport.watch(batch.sessionId, batch.requestId, result => {
      outcome = result
      clearTimeout(timer)
      void tick()
    })
    if (!closed && !outcome) timer = setTimeout(tick, 1250)
  }
  async function revoke(source, batch) {
    if (batch.sessionId) await bridge.revoke(batch.sessionId, batch.id)
    tracking.get(batch.id)?.()
    if (['preparing','submitting'].includes(batch.state)) return release(source, batch.id)
    await change(source, row => {
      const b = row.batches.find(b => b.id === batch.id)
      if (b) b.revoked = true
    })
  }
  const app = {
    t: defaultLabel,
    compare: gitReader(bridge, transport),
    transport, load, record, change, refresh, report, subscribe, show,
    submit: input => exclusive(input.source, () => submit(input)),
    revoke: (source, batch) => exclusive(source, () => revoke(source, batch)),
    inbox: inbox.snapshot, start: () => inbox.start(connect), check: inbox.check,
    attach(view) { views.add(view); return () => { views.delete(view) } },
    view(source, sessionId) {
      return [...views].map(get => get()).find(v => v && v.sessionId === sessionId && keyOf(v.source) === keyOf(source))
    },
    acknowledge: (source, id, keys, resolved) => change(source, row => acknowledge(row, id, keys, resolved), false),
    panel: () => panel, notice: () => notice,
    dispose() {
      stopped = true
      inbox.dispose()
      views.clear()
      clearTimeout(timeout)
      for (const stop of tracking.values()) stop()
      transport.dispose()
      broadcast?.close?.()
      db?.close()
      listeners.clear()
      cache.clear()
    },
  }
  return app
}
