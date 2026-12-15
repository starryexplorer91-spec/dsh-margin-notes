import React, { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import { keyOf } from './records.js'
import { bodyInView } from './inbox.js'
import { inboxGroups, inboxReturnIndex, openInboxThread, queueLabel, sourceName } from './presentation.js'

const noop = () => () => {}
const fallback = () => null
export function useLabels(app) {
  useSyncExternalStore(app.subscribeLanguage || noop, app.language || fallback)
  return app.t
}

export function Badge({ t, count }) {
  if (!count) return null
  return <span className="mr-badge" aria-label={t('unreadTotal', { n: count })}>{count > 99 ? '99+' : count}</span>
}

export function InboxButton({ app, open, queue }) {
  const { t } = app
  const { unread, offline, error } = useSyncExternalStore(app.subscribe, app.inbox)
  const panel = useSyncExternalStore(app.subscribe, app.panel)
  const trigger = useRef(null)
  const label = [t('inbox'), unread && t('unreadTotal', { n: unread }), queue,
    (offline || error) && t('offline')].filter(Boolean).join(' · ')
  return <button type="button" className="mr-inbox-button" ref={trigger}
    aria-label={label} title={label + ' · ' + t('pick')} aria-haspopup="dialog"
    aria-expanded={!!trigger.current && panel?.trigger === trigger.current} onClick={e => open(e.currentTarget)}>
    <svg width="16" height="16" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinejoin="round">
      <path d="M2 11l3-7h10l3 7v5H2zM2 11h5l1 2h4l1-2h5"/>
    </svg>
    <span className="mr-inbox-label">{t('notes')}</span>
    {queue && <svg aria-hidden="true" width="11" height="11" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeLinejoin="round">
      <path d="M1.5 10.5 2 8l6.5-6.5 2 2L4 10zM7 3l2 2"/>
    </svg>}
    <span aria-live="polite" aria-atomic="true"><Badge t={t} count={unread}/></span>
    {(offline || error) && <span aria-hidden="true">!</span>}
  </button>
}

export function FileName({ t, source, open, busy }) {
  return <button type="button" className="mr-file-name mr-ellipsis" disabled={busy} onClick={open}
    title={t('openFile') + ' · ' + source.path} aria-label={t('openFile') + ' · ' + source.label}>
    {source.label}
  </button>
}

export function Resolve({ app, source, item, run, busy }) {
  const { resolved, unread, id } = item
  const label = app.t(resolved ? 'reopen' : 'resolve')
  return <button type="button" disabled={busy} className="mr-resolve"
    onClick={() => run(() => app.acknowledge(source, id, resolved ? [] : unread, !resolved))}>
    {label}
  </button>
}

export function Inbox({ app, panel, record, run, busy, local }) {
  const { t } = app
  const state = useSyncExternalStore(app.subscribe, app.inbox)
  const { items, loading, offline, error, unread } = state
  const groups = inboxGroups(items)
  const [chosen, choose] = useState(panel.filter)
  const filter = chosen || (unread || !items.length ? 'unread' : groups.open.length ? 'open' : 'closed')
  const visible = groups[filter]
  const queue = queueLabel(t, record.drafts)
  const list = useRef(null)
  useEffect(() => {
    if (!loading && !chosen) choose(filter)
  }, [loading, chosen, filter])
  useEffect(() => { void (error ? app.start() : app.check()) }, [app])
  useLayoutEffect(() => {
    if (loading) return
    const port = list.current, mark = panel.returnTo
    port.scrollTop = panel.scrollTop || 0
    const index = inboxReturnIndex(visible, mark)
    if (index < 0) return
    const row = port.querySelectorAll('.mr-inbox-row')[index]
    if (!row) return
    port.scrollTop += row.getBoundingClientRect().top - port.getBoundingClientRect().top - mark.offset
    const action = row.querySelector('.mr-' + mark.action) || row.querySelector('.mr-preview')
    action?.focus({ preventScroll: true })
  }, [loading, panel])
  const home = (item, action = 'preview') => {
    const port = list.current
    const index = item ? visible.indexOf(item) : -1
    const row = index >= 0 && port.querySelectorAll('.mr-inbox-row')[index]
    const returnTo = row ? { index, id: item.id, key: keyOf(item.source), action,
      offset: row.getBoundingClientRect().top - port.getBoundingClientRect().top } : undefined
    return { ...panel, filter, scrollTop: port.scrollTop, returnTo, locked: false }
  }
  const show = item => run(() => openInboxThread(app, panel, home(item), item))
  const visit = (item, locate) => run(() => app.documents.open(panel, home(item, locate ? 'file-quote' : 'file-name'), item, locate))
  const markAll = () => run(async () => {
    for (const item of groups.unread) await app.acknowledge(item.source, item.id, item.unread)
  })
  const pick = () => run(() => {
    if (panel.onPick(panel.rect) === false) throw Error(t('chatUnavailable'))
    app.show(null)
  })
  return <>
    {!!items.length && <div className="mr-tabs mr-inbox-tabs">
      {Object.entries(groups).map(([key, group]) => {
        const count = key === 'unread' ? unread : group.length
        return <button type="button" key={key} aria-pressed={filter === key} disabled={busy}
          aria-label={`${t(key)} ${count}`} onClick={() => { choose(key); list.current.scrollTop = 0 }}>
          {t(key)}{key === 'unread' && !!count && <span>{count}</span>}
        </button>
      })}
      {filter === 'unread' && !!unread && <button type="button" className="mr-mark-all" disabled={busy} onClick={markAll}>{t('markAll')}</button>}
    </div>}
    <div className="mr-scroll mr-inbox-list" ref={list}>
      {(offline || error) && <div className="mr-pair mr-sync"><small role="alert">
        {t(error ? 'syncError' : 'offline')}</small><button disabled={busy} onClick={() => run(error ? app.start : app.check)}>{t('retry')}</button></div>}
      {loading ? <p className="mr-empty">{t('loading')}</p> : !error && !visible.length &&
        <p className="mr-empty" role="status">
          {t(!items.length ? 'emptyInbox' : { unread: 'emptyUnread', open: 'emptyOpen', closed: 'emptyClosed' }[filter])}
        </p>}
      {visible.map(item => {
        const { source, id } = item
        const name = sourceName(app, source)
        const badge = <Badge t={t} count={item.unread.length}/>
        const summary = <span className="mr-summary">{item.reply || item.text}</span>
        const quote = <span className="mr-context mr-ellipsis">{item.waiting && t('waiting') + ' · '}{item.quote}</span>
        return <div className="mr-inbox-row" key={keyOf(source) + ':' + id}>
          {source.kind === 'file' ? <div className="mr-file-entry">
            <div className="mr-meta">{badge}<FileName t={t} source={source} busy={busy} open={() => visit(item, false)}/></div>
            <button type="button" className="mr-preview" disabled={busy} title={t('show')} onClick={() => show(item)}>
              {summary}
            </button>
            <button type="button" className="mr-file-quote" disabled={busy} title={t('jump')}
              aria-label={t('jump') + ' · ' + item.quote} onClick={() => visit(item, true)}>
              {quote}
            </button>
          </div> : <button type="button" className="mr-preview" disabled={busy} onClick={() => show(item)} title={name}>
            <span className="mr-meta">{badge}<span className="mr-ellipsis">{name}</span></span>
            {summary}{quote}
          </button>}
          <Resolve app={app} source={source} item={item} busy={busy} run={run}/>
        </div>
      })}
    </div>
    <footer className="mr-pair mr-inbox-tools">
      <div className="mr-end">
        {!!record.threads.length && <button disabled={busy} onClick={() => local('history', home())}>{t('chatThreads')}</button>}
        {queue && <button disabled={busy} onClick={() => local('list', home())}>{queue}</button>}
      </div>
      {panel.onPick && <button className="mr-pick" disabled={busy} onClick={pick}>{t('pick')}</button>}
    </footer>
  </>
}

// A badge clears only for replies exposed in a visible discussion, never on
// opening the index, a collapsed thread, or a background document.
export function useReadReceipts(app, panel, thread, ref, warn, retry) {
  const first = useRef(true)
  const seenHere = useRef(new Set())
  useEffect(() => {
    if (!thread || panel.mode !== 'thread') return
    const container = ref.current
    const port = container.querySelector('.mr-scroll')
    const nodes = [...port.querySelectorAll('[data-unread-key]')]
    const doc = port.ownerDocument
    const win = doc.defaultView
    const viewport = win.visualViewport
    if (!nodes.length) { first.current = false; return }
    for (const node of nodes) seenHere.current.add(node.dataset.unreadKey)
    const acknowledge = () => {
      if (doc.hidden || !doc.hasFocus() || app.panel() !== panel) return
      const bounds = port.getBoundingClientRect()
      const frame = container.getBoundingClientRect()
      const top = viewport?.offsetTop ?? 0
      const screen = { top, bottom: top + (viewport?.height ?? win.innerHeight) }
      const keys = nodes.filter(n => {
        return bodyInView(bounds, n.querySelector('.mr-prose').getBoundingClientRect(), frame, screen)
      }).map(n => n.dataset.unreadKey)
      if (keys.length) void app.acknowledge(panel.source, thread.id, keys)
        .catch(() => warn(app.t('readError')))
    }
    if (first.current) {
      first.current = false
      nodes[0].scrollIntoView?.({ block: nodes[0].offsetHeight > port.clientHeight ? 'start' : 'nearest' })
    }
    let timer
    function schedule() { clearTimeout(timer); timer = setTimeout(acknowledge, 450) }
    const resize = win.ResizeObserver && new win.ResizeObserver(schedule)
    resize?.observe(port)
    schedule()
    win.addEventListener('resize', schedule)
    container.addEventListener('scroll', schedule, true)
    viewport?.addEventListener('scroll', schedule)
    viewport?.addEventListener('resize', schedule)
    win.addEventListener('focus', schedule)
    doc.addEventListener('visibilitychange', schedule)
    return () => {
      clearTimeout(timer)
      resize?.disconnect()
      win.removeEventListener('resize', schedule)
      container.removeEventListener('scroll', schedule, true)
      viewport?.removeEventListener('scroll', schedule)
      viewport?.removeEventListener('resize', schedule)
      win.removeEventListener('focus', schedule)
      doc.removeEventListener('visibilitychange', schedule)
    }
  }, [app, panel, thread, ref, warn, retry])
  return seenHere.current
}
