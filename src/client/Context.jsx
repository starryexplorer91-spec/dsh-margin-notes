import React, { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { historyPlan, permitHistory, setHistoryChoice } from './context.js'
import { summaryText } from './records.js'

function Preview({ t, plan, label, drafts }) {
  const box = useRef(null)
  useLayoutEffect(() => { box.current.focus({ preventScroll: true }) }, [])
  return <div className="mr-context-preview" role="region" aria-label={t('outgoing', { name: label })} tabIndex={0} ref={box}>
    <strong>{t('outgoing', { name: label })}</strong>
    <small>{t('contextOnly')}</small>
    {plan.pieces.map(piece => <div key={piece.id}>
      {drafts.length > 1 && <strong>{summaryText(drafts.find(d => d.id === piece.id).selection.text, 60)}</strong>}
      {JSON.parse(piece.history).map(({ question, replies }, i) => <div key={i}>
        <small>{t('pastQuestion')}</small>
        <div className="mr-prose" dir="auto">{question}</div>
        {replies.map((reply, j) => <div key={j}><small>{t('pastReply')}</small>
          <div className="mr-prose" dir="auto">{reply}</div></div>)}
      </div>)}
    </div>)}
  </div>
}

// Disclosure is ephemeral. A changed recipient, newly arrived answer or
// withdrawal closes the confirmation before another send is possible.
export function useSharing(app, panel, record, drafts, target, busy, run) {
  const { t } = app, { source, sessionId } = panel
  const initialOff = drafts.some(d => d.omitHistory)
  const [off, setOff] = useState(null)
  const [opened, open] = useState(null)
  const omit = off ?? initialOff
  const plan = useMemo(() => historyPlan(record, source, drafts, target, sessionId),
    [record, source, drafts, target, sessionId])
  const stamp = useMemo(() => plan.count ? JSON.stringify(plan) : null, [plan])
  const visible = !omit && !!stamp && opened === stamp
  function toggle(checked) {
    open(null)
    if (panel.mode === 'list') run(() => app.change(source, row => setHistoryChoice(row, drafts, !checked)))
    else setOff(!checked)
  }
  const confirm = plan.different && !omit
  const label = target === 'temporary' ? t('temporary') :
    stamp && app.transport.targets(sessionId).find(option => option.id === plan.recipient)?.label || t(target === 'current' ? 'current' : 'missingAgent')
  const widget = stamp ? <div className="mr-sharing">
    <div className="mr-pair">
      <label><input type="checkbox" disabled={busy} checked={!omit}
        onChange={e => toggle(e.target.checked)}/>
        {t(drafts.length > 1 ? 'shareMany' : 'shareContext', { n: plan.count })}</label>
      <button type="button" disabled={busy || omit} aria-expanded={visible}
        onClick={() => open(visible ? null : stamp)}>{t(visible ? 'hideContext' : 'previewContext')}</button>
    </div>
    {!!plan.omitted && !omit && <small>{t('omitted', { n: plan.omitted })}</small>}
    {visible && <Preview t={t} plan={plan} label={label} drafts={drafts}/>}
  </div> : plan.omitted ? <small>{t('noHistory')}</small> : null
  return { widget, omit, confirm, visible, reset: () => open(null), reveal: () => open(stamp),
    permission: () => omit ? undefined : permitHistory(plan, visible) }
}
