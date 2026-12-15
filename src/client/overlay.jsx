import React, { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useSharing } from './Context.jsx'
import { putDraft, size, uuid, unreadCount, unreadKeys } from './records.js'
import { Inbox, Badge, FileName, useReadReceipts } from './Inbox.jsx'
import { useLabels } from './use-labels.js'
import { noteError, errorLabel } from './errors.js'
import { Discussion, Drafts, History, Quote, ThreadActions } from './Discussion.jsx'
import { blockSubmitRepeat, leaveAfterSave, queueLabel, sourceName } from './presentation.js'

export function Icon() {
  return <svg width="15" height="15" viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.55" strokeLinejoin="round" strokeLinecap="round">
    <path d="M5 3h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-5l-4.4 3.2V14H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z"/><path d="M7 7h6M7 10h3.5"/>
  </svg>
}

function usePosition(ref, anchor, point, alignEnd = false) {
  useLayoutEffect(() => {
    const node = ref.current
    const place = () => {
      const { innerWidth: w, innerHeight: h } = window
      const { width, height } = node.getBoundingClientRect()
      const { top, left, bottom, right } = anchor
      const x = point ? right + 6 : alignEnd || right - left > 150 ? right - width : (left + right - width) / 2
      const above = top - height - 8
      const y = above > 8 && (point || bottom + height > h - 16) ? above : bottom + 8
      node.style.left = Math.max(8, Math.min(x, w - width - 8)) + 'px'
      node.style.top = Math.max(8, Math.min(h - height - 8, !point && w < 500 ? h : y)) + 'px'
    }
    const resize = window.ResizeObserver && new ResizeObserver(place)
    resize?.observe(node)
    window.addEventListener('resize', place)
    place()
    return () => { resize?.disconnect(); window.removeEventListener('resize', place) }
  }, [anchor, point, alignEnd])
}

function Point({ app, panel }) {
  const t = useLabels(app)
  const ref = useRef(null)
  usePosition(ref, panel.rect, true)
  return <button ref={ref} className="mr-ui mr-point" type="button" onMouseDown={e => e.preventDefault()}
    onClick={() => {
      if (size(panel.selection.text) > 1024 * 1024) {
        app.report(app.t('pickerTooLong')); app.show(null); return
      }
      app.show({ ...panel, mode: 'compose' })
    }}><Icon/>{t('note')}</button>
}

function Recipient({ t, transport, panel, value, update, disabled }) {
  const [allowed, permit] = useState(null)
  const id = panel.sessionId
  const options = transport.targets(id)
  useEffect(() => {
    let alive = true
    transport.temporaryAvailable(id).then(v => { if (alive) permit(v) }, () => { if (alive) permit(false) })
    return () => { alive = false }
  }, [id, transport])
  const current = options.find(t => t.id === id)
  const name = value === 'current' ? current?.label : value === 'temporary' ? t('temporary') : options.find(o => o.id === value)?.label
  return <label className="mr-target">
    <select aria-label={t('recipient')} title={name || t('recipient')} disabled={disabled} value={value} onChange={e => update(e.target.value)}>
      <option value="current">{t('current')}{current && ' · ' + current.label}</option>
      {value !== 'current' && value !== 'temporary' && !options.some(t => t.id === value) &&
        <option disabled value={value}>{t('missingAgent')}</option>}
      {options.filter(t => t.id !== id).map(t => <option key={t.id} value={t.id}>{t.label}</option>)}
      <option value="temporary" disabled={!allowed}>{t('temporary')} · {t(allowed ? 'readOnly' : allowed === null ? 'checking' : 'unavailable')}</option>
    </select>
  </label>
}

function Panel({ app, panel, notice }) {
  const { mode, source, selection, draft, threadId } = panel
  const t = useLabels(app)
  const compose = mode === 'compose'
  const list = mode === 'list'
  const inbox = mode === 'inbox'
  const history = mode === 'history'
  const title = t(list || history ? 'notes' : mode)
  const label = source.kind === 'chat' && !panel.home ? t('thisChat') : sourceName(app, source)
  const record = useSyncExternalStore(app.subscribe, () => app.record(source))
  const pending = useMemo(() => record.drafts.filter(d => !d.pending && d.staged), [record])
  const [body, setBody] = useState(compose ? draft?.text || '' : list ? record.summary : '')
  const [target, select] = useState(list ? panel.batchTarget || 'current' : 'current')
  const [busy, lock] = useState(false)
  const [error, warn] = useState('')
  const [saveFailed, setSaveFailed] = useState(false)
  const [draftId] = useState(() => draft?.id || uuid())
  const outgoing = useMemo(() => compose ? [draft || { id: draftId, threadId, selection }] : list ? pending : [],
    [compose, draft, draftId, threadId, selection, list, pending])
  const share = useSharing(app, panel, record, outgoing, target, busy, run)
  const changeBody = e => { setBody(e.target.value); share.reset() }
  const ref = useRef(null)
  usePosition(ref, panel.rect, false, !!panel.trigger)
  const thread = record.threads.find(t => t.id === threadId)
  const unseen = thread ? unreadKeys(thread) : []
  const [retry, setRetry] = useState(0)
  const seenHere = useReadReceipts(app, panel, thread, ref, warn, retry)
  const change = fn => app.change(source, fn)
  const go = (mode, props) => app.show({ source, sessionId: panel.sessionId, rect: panel.rect,
    valid: panel.valid, jump: panel.jump, trigger: panel.trigger, token: uuid(), mode,
    home: panel.home, back: panel.back, historyScroll: panel.historyScroll,
    batchTarget: list ? target : panel.batchTarget, ...props })
  async function run(operation) {
    if (panel.locked) return
    panel.locked = true
    lock(true); warn('')
    try { await operation() }
    catch (err) { warn(err instanceof Error ? err : 'failure') }
    finally { panel.locked = false; lock(false) }
  }
  function save(staged = false) {
    if (compose && body.trim()) {
      const d = { id: draftId, text: body, threadId: draft?.threadId || threadId,
        selection, staged: staged || !!draft?.staged, ...(share.omit && { omitHistory: true }) }
      return change(row => putDraft(row, d)).then(() => d)
    }
    if (list && record.summary !== body) return change(row => { row.summary = body })
  }
  function close() {
    if (app.panel() === panel) app.show(null)
  }
  panel.leave = () => {
    if (app.documents.cancel(panel)) { close(); return true }
    const unchanged = compose && body === draft?.text && share.omit === !!draft?.omitHistory
    return leaveAfterSave(panel, () => unchanged ? null : save(), () => {
      if (compose && body.trim() && body !== draft?.text) app.report(t(draft?.staged ? 'updated' : source.kind === 'chat' ? 'savedChat' : 'saved'))
      close()
    }, () => setSaveFailed(true), lock)
  }
  async function dismiss() {
    if (await panel.leave()) panel.trigger?.focus({ preventScroll: true })
  }
  useLayoutEffect(() => {
    if (!compose && !ref.current.contains(ref.current.ownerDocument.activeElement)) ref.current.focus({ preventScroll: true })
    if (history && panel.historyScroll) ref.current.querySelector('.mr-scroll').scrollTop = panel.historyScroll
  }, [panel])
  useEffect(() => {
    const element = ref.current
    const outside = e => {
      if (!element.contains(e.target) && !panel.trigger?.contains(e.target) && e.target.isConnected) panel.leave()
    }
    const key = e => {
      if (e.key === 'Escape' && !e.isComposing && (!e.defaultPrevented || element.contains(e.target))) {
        e.preventDefault(); e.stopPropagation()
        dismiss()
      }
    }
    document.addEventListener('pointerdown', outside, true)
    document.addEventListener('keydown', key, true)
    return () => {
      document.removeEventListener('pointerdown', outside, true)
      document.removeEventListener('keydown', key, true)
    }
  }, [panel])

  const edit = d => openList('compose', { draft: d, selection: d.selection })
  const showThread = th => go('thread', { threadId: th.id, historyScroll: ref.current.querySelector('.mr-scroll').scrollTop })
  const jump = (s, id) => run(async () => {
    await save()
    if (await panel.jump?.(s, id)) close()
    else warn('cannotLocate')
  })
  const openList = (destination, props) => run(async () => { await save(); go(destination, props) })
  const submit = () => run(async () => {
    if (share.confirm && !share.visible) { share.reveal(); return }
    const permit = share.permission()
    const d = await save()
    const drafts = compose ? [d] : pending
    if (drafts.some(item => !item || !panel.valid?.(item.selection))) {
      throw noteError('stale')
    }
    await app.submit({ source, sessionId: panel.sessionId, target, drafts, permit,
      summary: list ? body : '', grouped: list })
    close()
  })
  const handleKey = e => {
    e.stopPropagation()
    if (saveFailed || panel.detached) return
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !e.nativeEvent.isComposing) {
      e.preventDefault()
      if (compose && draft?.staged && body.trim()) stage()
      else if (compose ? body.trim() : pending.length) submit()
    }
  }
  const ready = compose ? !!body.trim() : pending.length > 0
  const editingBatch = compose && draft?.staged
  function stage() {
    run(async () => {
      await save(true)
      if (editingBatch) go('list')
      else { close(); app.report(t(source.kind === 'chat' ? 'stagedChat' : 'staged')) }
    })
  }
  const restore = home => run(async () => {
    await save()
    app.show({ ...home, token: uuid(), locked: false })
  })
  const viewing = mode === 'thread'
  const visit = viewing && panel.home && thread && source.kind === 'file'
    ? locate => run(() => app.documents.open(panel, panel.home, { source, id: threadId }, locate)) : null
  const back = viewing ? (panel.home ? () => restore(panel.home) : () => go('history'))
    : compose && draft ? () => openList('list')
    : compose && threadId ? () => openList('thread', { threadId })
    : panel.back && (() => restore(panel.back))
  const backTitle = t(viewing ? (panel.home ? 'back' : 'all') : compose ? (draft ? 'backList' : 'backThread') : 'back')
  const editor = compose || (list && !!pending.length)
  const shared = { app, source, record, run, busy, jump }
  if (saveFailed) return <section ref={ref} className="mr-ui mr-panel" role="dialog" aria-label={title}>
    <header className="mr-title"><strong>{title}</strong>
      <span className="mr-ellipsis">{source.kind === 'chat' ? t('sourceChat') : source.label}</span>
    </header>
    <div className="mr-scroll">
      <p role="alert">{t('saveError')}</p>
      <textarea autoFocus readOnly aria-label={t(compose ? 'noteBody' : 'summary')} value={body} rows={4}/>
    </div>
    <footer className="mr-end">
      <button disabled={busy} onClick={() => { if (window.confirm(t('confirmDiscard'))) close() }}>{t('discard')}</button>
      <button className="mr-primary" disabled={busy} onClick={dismiss}>{t('retry')}</button>
    </footer>
  </section>
  return <section ref={ref} className="mr-ui mr-panel" role="dialog" aria-label={title} data-view={mode} tabIndex={-1}
    onKeyDownCapture={blockSubmitRepeat}>
    <header className="mr-pair">
      {back && <button type="button" aria-label={backTitle} title={backTitle} className="mr-back" disabled={busy} onClick={back}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M7 3 2 8l5 5M2 8h12"/></svg>
      </button>}
      <div className="mr-title"><strong>{title}</strong>
        {visit ? <FileName t={t} source={source} busy={busy} open={() => visit(false)}/>
          : !inbox && <span className="mr-ellipsis" title={source.path || label}>{label}</span>}
      </div>
      {viewing && thread?.resolved && <small>{t('closed')}</small>}
      <button type="button" aria-label={t('close')} className="mr-close" disabled={busy} onClick={dismiss}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M4 4l8 8m0-8-8 8"/></svg>
      </button>
    </header>
    {inbox && <Inbox app={app} panel={panel} record={record} run={run} busy={busy} local={(mode, back) => go(mode, { back })}/>}
    {(list || history) && <div className="mr-tabs">
      <button aria-pressed={list} disabled={busy} onClick={() => !list && openList('list')}>
        {queueLabel(t, record.drafts) || t('unsent')}</button>
      <button aria-pressed={history} disabled={busy} onClick={() => !history && openList('history')}>
        {t('discussion')}<Badge t={t} count={unreadCount(record)}/></button>
    </div>}
    {!inbox && <div className="mr-scroll">
      {compose && <Quote t={t} selection={selection}/>}
      {list && <Drafts {...shared} change={change} edit={edit}/>}
      {history && <History {...shared} show={showThread}/>}
      {viewing && thread && <Discussion {...shared} panel={panel} thread={thread} seen={seenHere} visit={visit}/>}
      {viewing && !thread && <p className="mr-empty">{t('unknown')}</p>}
      {compose && <textarea autoFocus rows={3} maxLength={6000} disabled={busy} aria-label={t('noteBody')}
        value={body} placeholder={t('write')} onKeyDown={handleKey} onChange={changeBody}/>}
    </div>}
    {!error && notice && (inbox || (viewing && panel.home)) && <small className="mr-navigation-status" role="status">{notice}</small>}
    {error && <p className="mr-error" role="alert">{errorLabel(t, error)}
      {error === 'readError' && <button onClick={() => { warn(''); setRetry(n => n + 1) }}>{t('retry')}</button>}
    </p>}
    {editor && <footer>
      {list && <textarea rows={2} maxLength={6000} disabled={busy} aria-label={t('summary')}
        value={body} placeholder={t('optional')} onKeyDown={handleKey} onChange={changeBody}/>}
      {!editingBatch && share.widget}
      <div className="mr-pair mr-actions">
        {!editingBatch && <Recipient t={t} transport={app.transport} panel={panel} value={target}
          update={next => { select(next); share.reset() }} disabled={busy}/>}
        <div className="mr-end">
          {compose && !editingBatch && <button disabled={!ready || busy} onClick={stage}>{t('stage')}</button>}
          <button className="mr-primary" disabled={!ready || busy} onClick={editingBatch ? stage : submit}
            title={t('shortcut')} aria-keyshortcuts="Control+Enter Meta+Enter">
            {busy ? t('busy') : editingBatch ? t('saveBack') : share.confirm ? t(share.visible ? 'confirmSend' : 'checkContext')
              : compose ? t('sendOne') : t('sendBatch', { n: pending.length })}</button>
        </div>
      </div>
      {compose && target !== 'current' && <small>{t('singleRecipient')}</small>}
      {(target === 'temporary' || (compose ? selection.text.length : pending.reduce((s,d) => s + d.selection.text.length, 0)) > 1000) &&
        <small>{target === 'temporary' && t('newSession')}{t('sharing')}</small>}
    </footer>}
    {viewing && thread && <ThreadActions app={app} panel={panel} thread={thread} run={run} busy={busy} unseen={unseen}
      reveal={() => ref.current.querySelector('[data-unread-key]')?.scrollIntoView({ block: 'start' })}
      reply={() => {
        if (!panel.valid(thread.selection)) { warn('changedReply'); return }
        go('compose', { selection: thread.selection, threadId })
      }}/>}
  </section>
}

export function Overlay({ app }) {
  useEffect(() => { void app.start() }, [app])
  const panel = useSyncExternalStore(app.subscribe, app.panel)
  const notice = useSyncExternalStore(app.subscribe, app.notice)
  const navigationNotice = notice && (notice === app.t('quoteChanged') || notice === app.t('viewerHint')) ? notice : ''
  return <>
    {panel?.mode === 'point' ? <Point app={app} panel={panel}/> : panel && <Panel key={panel.token} app={app} panel={panel} notice={navigationNotice}/>}
    {!panel && notice && <div role="status" className="mr-ui mr-notice">{notice}</div>}
  </>
}
