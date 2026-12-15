import React, { useEffect, useState } from 'react'
import { parsePatch, relatedEdits } from '../document/git.js'
import { markdownText } from '../document/render.jsx'

export function GitDiff({ app, panel, thread }) {
  const { t } = app
  const [expanded, expand] = useState(false)
  const [data, set] = useState(null)
  const { source, sessionId } = panel
  const latest = thread.entries.at(-1)
  const stamp = latest?.replies.at(-1)?.replyId ?? latest?.itemId
  useEffect(() => {
    let active = true
    const load = () => {
      if (!active) return
      const ticket = ++revision
      void app.compare(source, sessionId).then(result => {
        if (!active || ticket !== revision) return
        const edits = result && relatedEdits(parsePatch(result.patch), thread.selection, markdownText)
        if (!edits?.length) { set(null); expand(false); return }
        const added = edits.reduce((n, e) => n + e.after.length, 0)
        const removed = edits.reduce((n, e) => n + e.before.length, 0)
        set({ head: result.head.slice(0, 8), added, removed, edits, expanded })
      }).catch(() => { if (active && ticket === revision) set(null) })
    }
    let revision = 0
    load()
    window.addEventListener('focus', load)
    return () => { active = false; window.removeEventListener('focus', load) }
  }, [app, source, sessionId, thread.id, stamp, expanded])
  if (!data) return null
  return <div className="mr-git">
    <button type="button" aria-expanded={expanded} onClick={() => expand(!expanded)}>
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="m4 2 4 4-4 4" fill="none"
        stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
      {t('gitDiff')} <span>−{data.removed} +{data.added}</span>
    </button>
    {expanded && <div className="mr-patch" tabIndex={0} role="region" aria-label={t('gitDiff')}>
      <small>{data.expanded ? t('gitBase', { head: data.head }) : t('gitChecking')}</small>
      {data.expanded && data.edits.map((edit, i) => <div key={i}>
        {edit.before.map((text, j) => <div key={j} data-op="del"><span>{edit.from + j + 1} −</span><code>{text}</code></div>)}
        {edit.after.map((text, j) => <div key={j} data-op="add"><span>{edit.to + j + 1} +</span><code>{text}</code></div>)}
      </div>)}
    </div>}
  </div>
}
