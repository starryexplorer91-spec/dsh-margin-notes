import { GitDiff } from './GitDiff.jsx'
import React, { useMemo, useState, useSyncExternalStore } from 'react'
import { Badge, Resolve } from './Inbox.jsx'
import { entriesOf, isUnread, putDraft, replyKey, summaryText, unreadKeys } from './records.js'
import { displayLocation, nextUnread, openInboxThread, quotePreview } from './presentation.js'

export function Quote({ t, selection, jump, visit, busy }) {
  const [full, toggle] = useState(false)
  const { text } = selection
  const preview = useMemo(() => quotePreview(text), [text])
  return <div className="mr-quote">
    <div className="mr-pair">
      <small className="mr-ellipsis">{displayLocation(t, selection)}{preview.clipped && ' · ' + t('chars', { n: text.length.toLocaleString() })}</small>
      <div className="mr-end">
        {preview.clipped && <button aria-expanded={full} onClick={() => toggle(!full)}>{t(full ? 'collapse' : 'expand')}</button>}
        {jump && <button onClick={jump}>{t('jump')}</button>}
      </div>
    </div>
    {visit ? <button className="mr-prose mr-quoted-text" type="button" disabled={busy} data-full={full}
      title={t('jump')} aria-label={t('jump') + ' · ' + preview.text} onClick={event => {
        const selected = event.currentTarget.ownerDocument.getSelection()
        if (event.detail && selected && !selected.isCollapsed && event.currentTarget.contains(selected.anchorNode)) return
        visit(true)
      }}>{full ? text : preview.text}</button>
      : <div className="mr-prose" data-full={full}>{full ? text : preview.text}</div>}
  </div>
}

export function Drafts({ app, source, record, change, busy, run, edit, jump }) {
  const { t } = app
  const interrupted = record.batches.filter(b => !b.revoked && ['submitting', 'preparing'].includes(b.state))
  return <>
    {interrupted.map(b => <div className="mr-item" key={b.id}>
      <small>{t('verifyBatch')}</small>
      <button disabled={busy} onClick={() => run(() => app.revoke(source, b))}>{t('restore')}</button>
    </div>)}
    {!record.drafts.length && <p className="mr-empty">{t('emptyDrafts')}</p>}
    {record.drafts.filter(d => !d.pending).map(d => <div key={d.id} className="mr-item mr-draft">
      <div className="mr-pair">
        <button className="mr-link mr-ellipsis" disabled={busy} onClick={() => jump(d.selection, d.threadId || d.id)}
          title={t('jump')}>{!d.staged && t('draft') + ' · '}{summaryText(d.selection.text, 60)}</button>
        <button disabled={busy} onClick={() => edit(d)}>{t('edit')}</button>
      </div>
      <div className="mr-prose">{summaryText(d.text, 180)}</div>
      <div className="mr-end">
        {!d.staged && <button disabled={busy} onClick={() => run(() => change(row => {
          row.drafts = row.drafts.filter(item => item.id !== d.id || item.pending)
        }))}>{t('deleteDraft')}</button>}
        <button disabled={busy} onClick={() => run(() => change(row => putDraft(row, { ...d, staged: !d.staged })))}>
          {t(d.staged ? 'unstage' : 'stage')}</button>
      </div>
    </div>)}
  </>
}

function status(batch) {
  return batch.revoked ? 'revoked' : batch.uncertain ? 'uncertain' : batch.state
}

export function History({ app, record, source, run, busy, jump, show }) {
  const { t } = app
  if (!record.threads.length) return <p className="mr-empty">{t('emptyHistory')}</p>
  const recent = record.batches.findLast(b => b.draftIds.length > 1)
  const threads = [...record.threads].reverse().map(th => ({ ...th, unread: unreadKeys(th) }))
    .sort((a, b) => Number(!!b.unread.length) - Number(!!a.unread.length) || Number(a.resolved) - Number(b.resolved))
  return <>
    {recent && <small className="mr-progress">{t('batchProgress', { n: entriesOf(record, recent.id).filter(e => e.replies.length).length, total: recent.draftIds.length })}</small>}
    {threads.map(th => {
      const entry = th.entries.at(-1)
      const batch = record.batches.find(b => b.id === entry.batchId)
      const reply = entry.replies.at(-1)
      const state = th.resolved ? 'closed' : th.unread.length ? 'unread' : reply ? 'answered' : status(batch)
      return <div key={th.id} className="mr-item mr-history">
        <div className="mr-pair">
          <button className="mr-link mr-ellipsis" disabled={busy} title={t('jump')} onClick={() => jump(th.selection, th.id)}>
            {summaryText(th.selection.text, 66)}</button>
          <Resolve app={app} source={source} item={th} run={run} busy={busy}/>
        </div>
        <button className="mr-preview" disabled={busy} title={t('show')} onClick={() => show(th)}>
          <span className="mr-summary">{summaryText(reply?.body || entry.text, 144)}</span>
          <span className="mr-meta"><Badge t={t} count={th.unread.length}/>{t(state)}</span>
        </button>
      </div>
    })}
  </>
}

function Entry({ app, source, thread, entry, batch, seen, busy, run }) {
  const { t } = app
  const [more, toggle] = useState(false)
  const progress = entry.progress
  const restricted = batch.restricted ?? (batch.agent === '临时评审' && app.transport.isReviewer?.(batch.sessionId))
  const agent = restricted ? t('temporary') : batch.agent
  const refresh = () => run(() => app.refresh(source, batch))
  const revoke = () => run(async () => {
    if (window.confirm(t('confirmRevoke', { n: batch.draftIds.length }))) await app.revoke(source, batch)
  })
  return <div className="mr-item mr-entry">
    <div className="mr-pair">
      <small className="mr-ellipsis" title={agent}>{t('author', { name: agent })}</small>
      {!batch.revoked && <button className="mr-more" disabled={busy} aria-label={t('more')} title={t('more')}
        aria-expanded={more} onClick={() => toggle(!more)}>•••</button>}
    </div>
    {more && !batch.revoked && <div className="mr-end mr-extra">
      <button disabled={busy} onClick={refresh}>{t('check')}</button>
      <button disabled={busy} onClick={revoke}>{t('revoke')}</button>
    </div>}
    <div className="mr-prose">{entry.text}</div>
    {!!entry.historyCount && <small>{t('sharedContext', { n: entry.historyCount })}</small>}
    {batch.summary && <small>{t('summaryLine', { text: batch.summary })}</small>}
    {entry.replies.map((r, i) => {
      const key = replyKey(entry, r)
      const unread = isUnread(thread, r)
      return <div className="mr-response" key={r.replyId || i} data-unread-key={unread ? key : undefined}>
        <div className="mr-meta"><span className="mr-ellipsis" title={agent}>{agent}</span>
          {(unread || seen.has(key)) && <span className="mr-new">{t('new')}</span>}
        </div>
        <div className="mr-prose">{r.body}</div>
        {!!r.sources?.length && <small>{t('sources', { parts: r.sources.map(s => s.split('#').at(-1)).join(', ') })}</small>}
      </div>
    })}
    {(!entry.replies.length || batch.revoked) && <div className="mr-pair">
      <small>{t(status(batch))}</small>
      {!batch.revoked && !more && <button disabled={busy} onClick={refresh}>{t('check')}</button>}
    </div>}
    {progress?.totalParts > 1 && <small>{t('progress', { n: progress.partsRead, total: progress.totalParts, saved: progress.checkpoints })}</small>}
  </div>
}

export function Discussion({ app, panel, thread, record, busy, run, seen, jump, visit }) {
  const { t } = app
  const { source } = panel
  return <>
    <Quote t={t} selection={thread.selection} visit={visit} busy={busy}
      jump={!visit && panel.jump && (() => jump(thread.selection, thread.id))}/>
    {source.kind === 'file' && <GitDiff key={thread.id} app={app} panel={panel} thread={thread}/>}
    {!panel.jump && <small>{t(source.kind === 'chat' ? 'detachedChat' : 'detachedFile')}</small>}
    {thread.entries.map(entry => <Entry key={entry.itemId} app={app} source={source} entry={entry}
      batch={record.batches.find(b => b.id === entry.batchId)} thread={thread} seen={seen} busy={busy} run={run}/>)}
  </>
}

export function ThreadActions({ app, panel, thread, run, busy, unseen, reveal, reply }) {
  const { t } = app
  const { items } = useSyncExternalStore(app.subscribe, app.inbox)
  const next = panel.home && nextUnread(items, panel.source, thread.id)
  return <footer className="mr-pair mr-thread-actions">
    {unseen.length ? <button disabled={busy} onClick={reveal}>
      <Badge t={t} count={unseen.length}/>{t('next')}</button>
      : next && <button disabled={busy} onClick={() => run(() => openInboxThread(app, panel, panel.home, next))}>{t('nextThread')}</button>}
    <div className="mr-end">
      <Resolve app={app} source={panel.source} item={{ ...thread, unread: unseen }} run={run} busy={busy}/>
      {!thread.resolved && panel.valid && <button className="mr-primary" disabled={busy} onClick={reply}>{t('reply')}</button>}
    </div>
  </footer>
}
