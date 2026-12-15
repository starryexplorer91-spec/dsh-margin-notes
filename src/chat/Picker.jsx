import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { access, makeSelection, STALE, stillSelected, tooLong, visibleRows } from './messages.js'
import { defaultLabel } from '../client/labels.js'
import { messageLabel } from '../client/location.js'

function readPage(ctx, id, binding) {
  const current = access(ctx, id, binding)
  if (!current) throw new Error(STALE)
  return { rows: visibleRows(ctx, current.chat), hasMore: current.state.hasMore, running: current.state.running }
}

// Checkboxes are independent, even outside the last range. Adapt only the selected
// rows to the projection so loading history never adds an unchecked message.
function project(rows, choices, clips, t) {
  const chosen = rows.filter(row => choices.get(row.seq))
  if (!chosen.length) return null
  return makeSelection(chosen, { from: chosen[0].seq, to: chosen.at(-1).seq, excluded: new Set(), clips }, t)
}

function Message({ row, checked, toggleCheck, anchor, choose, clip, setClip, expanded, toggle, t }) {
  const { seq, text } = row
  const label = messageLabel(row, t)
  const shown = clip ? text.slice(...clip) : text
  const preview = shown.length > 120 ? shown.slice(0, 120) + '…' : shown
  return <li data-included={checked} data-anchor={anchor === seq}>
    <div className="dmnc-tools">
      <label><input type="checkbox" checked={!!checked} onChange={toggleCheck} />{label}
        {checked === false && <small>{t('pickerExcluded')}</small>}
      </label>
      <button type="button" onClick={choose}>
        {t(anchor === null ? 'pickerStart' : anchor === seq ? 'pickerCancel' : 'pickerEnd')}
      </button>
    </div>
    <button type="button" className="dmnc-preview" onClick={toggle} aria-expanded={expanded}>
      <span>{t(expanded ? 'pickerCollapse' : 'pickerExpand')}</span>
      {clip && <strong>{t('pickerClip', { n: shown.length })}</strong>}
      {preview}
    </button>
    {expanded && <>
      <textarea aria-label={label + ' ' + t('pickerBody')} readOnly rows={5} value={text} onSelect={e => {
        if (!checked) return
        const { selectionStart: start, selectionEnd: end } = e.currentTarget
        // Collapsing a selection must not implicitly restore the entire message.
        if (start !== end) setClip([start, end])
      }} />
      <div className="dmnc-tools">
        <small>{!checked ? t('pickerSelectFirst') : clip && !shown.trim() ? t('pickerInvalid') : t('pickerSelectText')}</small>
        {clip && <button type="button" onClick={() => setClip(null)}>{t('pickerRestore')}</button>}
      </div>
    </>}
  </li>
}

export function Picker({ ctx, binding, ChatAction, action, rect, dismiss, t = defaultLabel }) {
  const { sessionId: id } = action
  const ref = useRef(null)
  const list = useRef(null), prepend = useRef(null)
  const [page, setPage] = useState(() => {
    try { return readPage(ctx, id, binding) } catch { return null }
  })
  // false means explicitly excluded. Overlapping ranges must not undo exclusions.
  const [choices, setChoices] = useState(() => new Map())
  const [clips, setClips] = useState(() => new Map())
  const [anchor, setAnchor] = useState(null)
  const [expanded, setExpanded] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  // DSH binds t once; compare the role labels to rebuild only the projection,
  // never the user’s checkboxes or excerpt offsets, after a language change.
  const user = t('pickerUser'), assistant = t('pickerAssistant')
  const selection = useMemo(() => page && project(page.rows, choices, clips, t),
    [page, choices, clips, t, user, assistant])
  const count = [...choices.values()].filter(Boolean).length
  const oversized = selection && tooLong(selection.text)

  useLayoutEffect(() => {
    const dialog = ref.current
    if (dialog.showModal) dialog.showModal()
    else dialog.open = true
    return () => dialog.close?.()
  }, [])

  // Keep chronological order but start near the current conversation. When
  // history is prepended, leave the visible messages where the user put them.
  useLayoutEffect(() => {
    if (!list.current) return
    list.current.scrollTop = list.current.scrollHeight - (prepend.current ?? 0)
    prepend.current = null
  }, [page])

  async function earlier() {
    setBusy(true)
    setError('')
    try {
      const current = access(ctx, id, binding)
      if (!current) throw new Error(STALE)
      if (current.state.historyLoadStatus === 'pendingConsumption') binding.session.consumeOlder()
      else if (!current.state.loadingOlder) await binding.session.loadOlder()
      const next = readPage(ctx, id, binding)
      const status = binding.session.getSnapshot().historyLoadStatus
      if (status !== 'idle') {
        setError(status === 'error' ? 'pickerFailed' : 'pickerPending')
        return
      }
      // Prepend only; do not re-evaluate or grow the user's choices on a live append.
      const before = page.rows[0]?.seq ?? Infinity
      const older = next.rows.filter(r => r.seq < before)
      if (list.current) prepend.current = list.current.scrollHeight - list.current.scrollTop
      setPage({ ...next, rows: [...older, ...page.rows] })
    } catch {
      setError('pickerFailed')
    } finally { setBusy(false) }
  }

  function verify(event) {
    try {
      const current = access(ctx, id, binding)
      if (current && stillSelected(ctx, current.chat, selection)) return
    } catch { /* A stale generation or failed projection must not be used. */ }
    event.preventDefault()
    event.stopPropagation()
    setPage(null)
  }

  function choose(seq) {
    if (anchor === null) return setAnchor(seq)
    if (anchor !== seq) {
      const next = new Map(choices)
      for (const row of page.rows) {
        if (row.seq >= Math.min(anchor, seq) && row.seq <= Math.max(anchor, seq) && !next.has(row.seq)) next.set(row.seq, true)
      }
      setChoices(next)
    }
    setAnchor(null)
  }

  function clear() {
    setChoices(new Map())
    setClips(new Map())
    setAnchor(null)
  }

  const messages = selection?.messages
  const bounds = messages && ` · #${messages[0].seq}` + (messages.length > 1 ? `–#${messages.at(-1).seq}` : '')
  return <dialog ref={ref} className="dmnc-dialog" aria-label={t('pickerTitle')}
    onCancel={dismiss} onClick={e => { if (e.target === ref.current) dismiss() }}>
    <div>
      <header className="dmnc-tools"><h2>{t('pickerTitle')}</h2>
        <button type="button" onClick={dismiss}>{t('pickerClose')}</button>
      </header>
      {!page ? <p role="alert">{t('pickerStale')}</p> : <>
        <div className="dmnc-tools">
          <p>{t(page.rows.length ? 'pickerHint' : 'pickerEmpty')} {page.running && t('pickerRunning')}</p>
          {page.hasMore && <button type="button" disabled={busy} onClick={earlier}>
            {t(busy ? 'pickerLoading' : 'pickerEarlier')}
          </button>}
        </div>
        {error && <p role="alert">{t(error)}</p>}
        <ol ref={list}>
          {page.rows.map(row => {
            const { seq } = row
            return <Message key={row.messageId} row={row} t={t} anchor={anchor} choose={() => choose(seq)}
              checked={choices.get(seq)} toggleCheck={() => {
                setChoices(new Map(choices).set(seq, !choices.get(seq)))
              }} clip={clips.get(seq)} setClip={clip => {
                const next = new Map(clips)
                if (clip) next.set(seq, clip)
                else next.delete(seq)
                setClips(next)
              }} expanded={expanded === seq} toggle={() => setExpanded(expanded === seq ? null : seq)} />
          })}
        </ol>
        {!!page.rows.length && <footer className="dmnc-tools">
          <span role="status">{anchor !== null ? t('pickerAnchor', { n: anchor })
            : oversized ? t('pickerTooLong') : count && !selection ? t('pickerInvalid')
            : t('pickerCount', { n: count }) + (bounds ?? '')}</span>
          {anchor !== null ? <button type="button" onClick={() => setAnchor(null)}>{t('pickerCancel')}</button>
            : choices.size > 0 && <button type="button" onClick={clear}>{t('pickerClear')}</button>}
          {anchor === null && !busy && selection && !oversized && <span onClickCapture={verify}>
            <ChatAction {...action} selection={selection} rect={rect} dismiss={dismiss} />
          </span>}
        </footer>}
      </>}
    </div>
  </dialog>
}
