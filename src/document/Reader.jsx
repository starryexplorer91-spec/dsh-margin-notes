import { displayLocation } from '../client/location.js'
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Page, markdownText } from './render.jsx'
import { gitLocation } from './git.js'
import { indexText, locate } from './text.js'
import { watchSelection } from './selection.js'
import { hitMark, matchRanges, measure, paintRanges, pinWidth } from './marks.js'

const empty = []

export function Reader({ host, view, t, select, marks = empty, focus, open, activeSelection, verify, compare }) {
  const { content: { text, eof }, scrollportRef, wrap } = host
  const width = useMemo(() => pinWidth(marks), [marks])
  const body = useRef(null), index = useRef(null), painted = useRef(empty)
  const report = useRef(select), lastJump = useRef(null)
  const [{ pins, bands, missing, gutter }, setLayout] = useState({ pins: empty, bands: empty, missing: empty })
  const [warning, warn] = useState('')
  const [pulse, setPulse] = useState(null)
  const [hint, setHint] = useState(null)
  const focusId = focus?.id, nonce = focus?.nonce
  const enabled = !!select

  // Keep listeners alive during drags even if another page arrives, or a
  // parent recreates callbacks on every native scroll-position update.
  useLayoutEffect(() => { report.current = select })
  useLayoutEffect(() => {
    if (enabled) index.current = indexText(body.current, view, eof)
    if (enabled && verify) {
      verify.current = selection => body.current?.isConnected && !!locate(index.current, selection)
      return () => { verify.current = null }
    }
  }, [text, view, eof, enabled, verify])
  useLayoutEffect(() => {
    if (!enabled) return
    return watchSelection(() => index.current, body.current.parentElement,
      (...args) => report.current?.(...args), warn)
  }, [enabled])

  useLayoutEffect(() => {
    if (!enabled) return
    const port = body.current.parentElement
    const win = port.ownerDocument.defaultView
    const pendingJump = focusId && (lastJump.current?.id !== focusId || lastJump.current.nonce !== nonce)
    const here = index.current
    const match = hint?.index === here && hint.id === focusId && hint.nonce === nonce ? hint.position : null
    const { ranges, missing } = matchRanges(here, marks, activeSelection, pendingJump ? { id: focusId } : pulse, match)
    let alive = true, searching = false
    function notFound() {
      if (!alive) return
      lastJump.current = { id: focusId, nonce }
      setPulse(lastJump.current)
      focus.missing?.()
    }
    function assist(mark) {
      if (searching) return
      if (!compare || match || mark.pending || mark.selection.view !== view) return notFound()
      searching = true
      // Ignore slow reads from a closed, switched, repaged or edited view.
      void compare().then(diff => alive && gitLocation(here, text, mark.selection, diff, markdownText))
        .then(position => {
          if (!alive) return
          if (!position) return notFound()
          setHint({ id: focusId, nonce, index: here, position })
        }, notFound)
    }
    painted.current = ranges
    const unpaint = paintRanges(win, ranges)
    function position() {
      const boxes = measure(port, ranges, !unpaint)
      // The prose column is centered in wide panes; keep its markers in the margin.
      const gutter = body.current.offsetLeft + 5
      setLayout({ ...boxes, missing, gutter })
      if (!focusId || (lastJump.current?.id === focusId && lastJump.current.nonce === nonce)) return
      const point = boxes.target
      if (point?.id === focusId) {
        lastJump.current = { id: focusId, nonce }
        port.scrollTop = Math.max(0, point.top - port.clientHeight / 3)
        if (point.left < port.scrollLeft || point.left > port.scrollLeft + port.clientWidth - 12) {
          port.scrollLeft = Math.max(0, point.left - port.clientWidth / 3)
        }
        setPulse(lastJump.current)
        if (match) focus.assisted?.()
      } else if (missing.some(mark => mark.id === focusId)) {
        // Only an explicit jump can ask the owner's normal end-of-scroll
        // paging path for more content. Never fetch through another Session.
        if (!eof) port.scrollTop = port.scrollHeight
        else assist(missing.find(mark => mark.id === focusId))
      }
    }
    position()
    const observer = win.ResizeObserver && new win.ResizeObserver(position)
    observer?.observe(body.current)
    observer?.observe(port)
    win.addEventListener('resize', position)
    return () => {
      alive = false
      observer?.disconnect()
      win.removeEventListener('resize', position)
      unpaint?.()
      painted.current = empty
    }
  }, [text, view, eof, enabled, marks, activeSelection, focusId, nonce, pulse, wrap, compare, hint])
  useEffect(() => {
    if (pulse) {
      const timer = setTimeout(() => { setPulse(null); setHint(null) }, 1600)
      return () => clearTimeout(timer)
    }
  }, [pulse, hint])

  return <div ref={scrollportRef} className="mn-doc-port" data-wrap={wrap} style={{ '--mn-doc-pin-width': width + 'px' }}>
    <article ref={body} className={'mn-doc-body mn-doc-' + view} tabIndex={0}
      aria-label={t(view === 'markdown' ? 'docProse' : 'docCode')}
      onClick={event => {
        const id = hitMark(event, painted.current)
        if (id) open(id)
      }}>
      <Page view={view} text={text} />
    </article>
    {bands.map(({ kind, style }, i) => <i key={i} aria-hidden="true" className="mn-doc-band"
      data-state={kind} style={style} />)}
    {pins.map(({ mark, kind, badgeTop }) => {
      const label = [t('docOpen', { n: mark.number }), mark.pending && t('docPending'),
        mark.resolved && t('docResolved'), mark.unread > 0 && t('docUnread', { n: mark.unread })]
        .filter(Boolean).join(' · ')
      return <button type="button" key={mark.id} className="mn-doc-pin" data-state={kind} data-number={mark.number}
        data-unread={mark.unread || undefined} data-pending={mark.pending || undefined}
        style={{ top: badgeTop, left: gutter }} onClick={() => open(mark.id)}
        aria-label={label} title={label + ' · ' + displayLocation(t, mark.selection)} />
    })}
    {warning && <p className="mn-doc-note" role="status">{t('docRange')}</p>}
    {!!missing.length && <div className="mn-doc-note" role="status">
      {t(eof ? 'docMissing' : 'docLoading')}
      {missing.map(mark => <button type="button" key={mark.id} onClick={() => open(mark.id)}>
        {t('docNote', { n: mark.number })}
      </button>)}
    </div>}
  </div>
}
