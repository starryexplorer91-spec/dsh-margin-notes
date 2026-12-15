import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { chatSource, tooLong } from './messages.js'
import { useLabels } from '../client/use-labels.js'
import { jumpTo, pick, samePick, validSelection } from './selection.js'
import { Picker } from './Picker.jsx'
import { styles } from './styles.js'

const ID = 'dsh-margin-notes'
const SLOT = 'conversation.chat.text-interaction'
const SURFACE = '[data-text-interaction-surface]'
const hasQuote = ctx => ctx.uiConversation.interactions.getSnapshot().includes('quote')

// DSH dispatches in registration order and stops at the first open(). With
// message-quotes installed we leave that interaction entirely to DSH. A portal
// appends one sibling to its already-positioned surface; no cloned quote logic,
// slot shadowing, second floating layer, copy handlers or selection mutations.
function watchQuote(ctx, id, doc, publish) {
  const view = doc.defaultView
  let pressed = false, shift = false, observer, frame
  function reset() {
    if (frame !== undefined) view.cancelAnimationFrame(frame)
    observer?.disconnect()
    frame = observer = undefined
    publish(null)
  }
  function inspect() {
    frame = undefined
    observer?.disconnect()
    if (!hasQuote(ctx)) return reset()
    const selected = pick(ctx, id, doc)
    const surface = selected?.flow.querySelector(':scope > ' + SURFACE)
    if (!surface) return reset()
    // If DSH changes these seams, leave its UI intact. The header picker remains.
    const sync = () => {
      const native = surface.querySelector('[data-slot="' + SLOT + '"] button')
      if (!native || surface.getAttribute('aria-hidden') !== 'false' || !surface.isConnected) {
        publish(null)
        return
      }
      publish({ selected, surface, dismiss: reset })
    }
    observer = new view.MutationObserver(sync)
    observer.observe(surface, { attributeFilter: ['aria-hidden'], childList: true })
    sync()
  }
  function schedule() {
    if (pressed || shift || frame !== undefined || !hasQuote(ctx)) return
    if (doc.getSelection()?.isCollapsed) return reset()
    frame = view.requestAnimationFrame(inspect)
  }
  function cancel() { pressed = shift = false; reset() }
  function down(e) {
    if (e.target.closest?.(SURFACE)) return
    reset()
    pressed = e.button === 0
  }
  function up() { if (pressed) { pressed = false; schedule() } }
  function keydown(e) {
    if (e.key === 'Escape') cancel()
    else if (e.key === 'Shift' || e.shiftKey) { shift = true; reset() }
  }
  function keyup(e) { if (shift && !e.shiftKey) { shift = false; schedule() } }
  const events = [
    [doc, 'selectionchange', schedule], [doc, 'pointerdown', down, true],
    [doc, 'pointerup', up], [doc, 'pointercancel', cancel],
    [doc, 'keydown', keydown], [doc, 'keyup', keyup], [view, 'blur', cancel],
  ]
  for (const [target, name, listener, capture] of events) target.addEventListener(name, listener, capture)
  return () => {
    for (const [target, name, listener, capture] of events) target.removeEventListener(name, listener, capture)
    reset()
  }
}

function actionProps(ctx, host, t) {
  const { sessionId } = host
  return { host, sessionId, source: chatSource(sessionId, t),
    valid: selection => validSelection(ctx, sessionId, selection), jump: selection => jumpTo(ctx, sessionId, selection) }
}

function Inline({ ctx, ChatAction, host, selected, dismiss, native = false, app }) {
  const t = useLabels(app)
  if (!selected) return null
  const { rect, selection } = selected
  function verify(event) {
    const latest = pick(ctx, host.sessionId, document, native ? host.readText() : undefined)
    if (samePick(selected, latest)) return
    event.preventDefault()
    event.stopPropagation()
    dismiss()
  }
  return <span className="dmnc-inline" onPointerDown={e => e.preventDefault()} onClickCapture={verify}>
    {tooLong(selection.text) ? <span role="alert">{t('pickerTooLong')}</span>
      : <ChatAction {...actionProps(ctx, host, t)} selection={selection} rect={rect} dismiss={dismiss} />}
  </span>
}

function Header({ ctx, ChatAction, host, app }) {
  const t = useLabels(app)
  const [pair, setPair] = useState(null)
  const [picker, setPicker] = useState(null)
  const { sessionId } = host
  const ready = host.useSession(s => s.sessionId === sessionId && s.openState === 'open' && !s.removed &&
    (s.subagent === null || s.subagent?.address?.mode === 'continuable'))
  useEffect(() => {
    if (ready) return watchQuote(ctx, sessionId, document, setPair)
    setPicker(null)
  }, [ctx, sessionId, ready])
  if (!ready) return null
  const action = actionProps(ctx, host, t)
  return <>
    <style>{styles}</style>
    <ChatAction {...action} onPick={rect => {
      const binding = ctx.sessions.binding(sessionId)
      if (!binding) return false
      ctx.uiConversation.binding(binding)?.activate?.('chat')
      setPicker({ binding, rect })
      return true
    }}/>
    {pair && createPortal(<Inline ctx={ctx} app={app} ChatAction={ChatAction} host={host}
      selected={pair.selected} dismiss={pair.dismiss} />, pair.surface)}
    {picker && <Picker ctx={ctx} ChatAction={ChatAction} action={action} {...picker} t={t} dismiss={() => setPicker(null)} />}
  </>
}

export function registerChat(ctx, ChatAction, app) {
  ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register({
    name: 'conversation.session.header.utilities', id: ID, order: 50,
  }, host => <Header key={host.sessionId} ctx={ctx} ChatAction={ChatAction} host={host} app={app} />))

  // Without the quote plugin, use our own keyed DSH interaction. Check the
  // *live* roster even when this plugin happened to register before quote.
  ctx.slots.inject(SLOT, () => ctx.slots.register({ name: SLOT, key: ID }, host =>
    <Inline ctx={ctx} app={app} ChatAction={ChatAction} host={host} native dismiss={host.dismiss}
      selected={pick(ctx, host.sessionId, document, host.readText())} />))
  ctx.effect(() => ctx.uiConversation.interactions.register({
    id: ID,
    onInteraction(request) {
      if (request.trigger !== 'selection' || !request.hasSelection || hasQuote(ctx)) return
      if (pick(ctx, request.sessionId, document, request.readText())) request.open()
    },
  }), ID + ': chat selection')
}
