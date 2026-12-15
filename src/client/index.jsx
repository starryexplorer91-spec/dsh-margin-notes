import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { createBridge } from '../host/bridge.js'
import { registerDocuments } from '../document/index.jsx'
import { registerChat } from '../chat/index.jsx'
import { createTransport } from '../session/index.js'
import { createController } from './controller.js'
import { createDocumentNavigation } from './navigation.js'
import { marksFor, keyOf, unreadCount, uuid } from './records.js'
import { queueLabel } from './presentation.js'
import { installLabels } from './labels.js'
import { Badge, InboxButton } from './Inbox.jsx'
import { useLabels } from './use-labels.js'
import { Overlay, Icon } from './overlay.jsx'
import './theme.css'

export const inject = ['slots', 'locale', 'uiConversation', 'documentPreviews', 'sidebarRight', 'sessions',
  'workspaces', 'remoteAccess', 'remote', 'remote.agentPresets', 'remote.workspaceFiles', 'connection']

function useReview(app, source, sessionId, header = true) {
  const key = keyOf(source)
  const snapshot = useCallback(() => app.record(source), [app, key])
  const record = useSyncExternalStore(app.subscribe, snapshot)
  useEffect(() => {
    if (!header) return
    void app.load(source)
    return () => {
      const p = app.panel()
      if (p?.sessionId === sessionId && (keyOf(p.source) === key || (p.home && keyOf(p.home.source) === key))) {
        if (p.leave) { p.detached = true; p.leave() }
        else app.show(null)
      }
    }
  }, [sessionId, key, header])
  return record
}

function useView(app, ref, props) {
  const current = useRef(props)
  current.current = props
  useEffect(() => app.attach(() => ref.current?.getClientRects().length ? current.current : null), [app, ref])
}

function context(props) {
  const { source, sessionId, jump, valid } = props
  return { source, sessionId, jump, valid, token: uuid() }
}

async function launch(app, props, mode, rect, extras) {
  const current = app.panel()
  if (current?.leave) {
    const done = current.leave()
    if (done !== true && !(await done)) return
    if (app.panel()) return
  }
  if (extras?.trigger && current?.trigger === extras.trigger) return
  const position = mode === 'inbox' ? app.documents.takePosition(props.sessionId) : null
  app.show({ ...context(props), mode, rect, ...position, ...extras })
}

function components(app) {
  function ReviewSurface({ source, sessionId, host, children }) {
    const { tab } = host.useTabInfo()
    const t = useLabels(app)
    const record = useReview(app, source, sessionId)
    const panel = useSyncExternalStore(app.subscribe, app.panel)
    const marks = useMemo(() => marksFor(record), [record])
    const [focus, setFocus] = useState(null)
    const compare = useCallback(() => app.compare(source, sessionId), [source, sessionId])
    const bar = useRef(null), verify = useRef(null)
    const active = panel && panel.source.kind === source.kind && panel.source.key === source.key && panel.sessionId === sessionId
    const props = { sessionId, source, address: host.resourceAddress,
      jump: (_, id) => {
        setFocus({ id, nonce: uuid(), revision: tab.navigation.revision, missing: () => app.report(t('quoteChanged')) })
        return true
      },
      valid: selection => verify.current?.(selection) === true }
    useView(app, bar, props)
    // Wait for the owner to restore its scroll position before revealing a
    // range. Reopening the same tab also delivers a new navigation revision.
    useEffect(() => {
      if (!tab.visible) return
      const frame = requestAnimationFrame(() => {
        const jump = app.documents.receive(sessionId, source, tab)
        if (jump) setFocus(jump)
      })
      return () => cancelAnimationFrame(frame)
    }, [sessionId, source.key, tab.id, tab.visible, tab.navigation.revision, panel])
    const show = (mode, extras) => launch(app, props, mode, bar.current.getBoundingClientRect(), extras)
    const select = (selection, rect) => {
      if (!selection) {
        if (app.panel()?.mode === 'point' && app.panel().source.key === source.key) app.show(null)
        return
      }
      launch(app, props, 'point', rect, { selection })
    }
    const open = id => {
      const draft = record.drafts.find(d => d.id === id)
      if (draft?.pending) return show('list')
      if (draft) return show('compose', { selection: draft.selection, draft })
      show('thread', { threadId: id })
    }
    const activeSelection = active ? panel.selection : undefined
    const queued = queueLabel(t, record.drafts)
    const unread = unreadCount(record)
    const hasThreads = record.threads.length > 0
    const currentFocus = focus && tab.visible && focus.revision === tab.navigation.revision
      ? { ...focus, assisted: () => app.report(t('gitLocated')) } : null
    return <div className="mr-surface">
      <div className="mr-ui mr-bar" ref={bar}>
        {queued && <button type="button" aria-haspopup="dialog" onClick={e => show('list', { trigger: e.currentTarget })}>{queued}</button>}
        {hasThreads && <button type="button" aria-haspopup="dialog" onClick={e => show('history', { trigger: e.currentTarget })}>
          <Icon/>{t('discussion')} {record.threads.length}<Badge t={t} count={unread}/>
        </button>}
      </div>
      {children({ marks, focus: currentFocus, select, open, activeSelection, verify, compare })}
    </div>
  }
  function ChatAction({ sessionId, source, selection, jump, valid, dismiss, rect, onPick }) {
    const t = useLabels(app)
    const ref = useRef(null)
    const props = { source, sessionId, jump, valid }
    useView(app, ref, props)
    const record = useReview(app, source, sessionId, !selection)
    if (!selection) return <span className="mr-ui mr-header" ref={ref}>
      <InboxButton app={app} queue={queueLabel(t, record.drafts)} open={trigger => {
        launch(app, props, 'inbox', trigger.getBoundingClientRect(), { trigger, onPick })
      }}/>
    </span>
    return <button type="button" className="mr-ui mr-action" onMouseDown={e => e.preventDefault()}
      onClick={e => {
        launch(app, props, 'compose', rect || e.currentTarget.getBoundingClientRect(), { selection })
        dismiss?.()
      }}><Icon/>{t('note')}</button>
  }
  return { ReviewSurface, ChatAction }
}

export function apply(ctx) {
  const app = createController(createTransport(ctx), createBridge(ctx))
  installLabels(ctx, app)
  ctx.effect(() => {
    app.documents = createDocumentNavigation(ctx, app)
    return () => { app.documents.dispose(); app.dispose() }
  }, 'margin notes: lifecycle')
  const { ReviewSurface, ChatAction } = components(app)
  ctx.slots.inject('shell.overlay', () => ctx.slots.register({
    name: 'shell.overlay', id: 'dsh-margin-notes', order: 16,
  }, () => <><style>{MARGIN_CSS}</style><Overlay app={app} /></>))
  registerDocuments(ctx, ReviewSurface, app)
  registerChat(ctx, ChatAction, app)
}
