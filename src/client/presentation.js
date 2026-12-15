import { keyOf, uuid } from './records.js'

// A single held key must not both reveal a cross-agent preview and send it.
// Capture repeated shortcuts and native Enter activation on focused buttons.
export function blockSubmitRepeat(event) {
  if (event.key !== 'Enter' || !event.repeat || event.nativeEvent.isComposing) return
  if (!event.ctrlKey && !event.metaKey && event.target.tagName !== 'BUTTON') return
  event.preventDefault()
  event.stopPropagation()
}

// The outside pointer and the next launcher can arrive during the same write.
// Keep the shell editor's text available on failure, even after a file closes.
export function leaveAfterSave(panel, save, close, fail, lock) {
  if (panel.leaving) return panel.leaving
  if (panel.locked) return false
  const write = save()
  if (!write) { close(); return true }
  panel.locked = true
  lock(true)
  panel.leaving = write.then(() => { close(); return true }, () => { fail(); return false }).finally(() => {
    panel.leaving = null
    panel.locked = false
    lock(false)
  })
  return panel.leaving
}

export function displayLocation(t, selection) {
  const { messages, location, view } = selection
  if (messages?.length === 1) {
    return t(messages[0].role === 'user' ? 'pickerUser' : 'pickerAssistant') + ' · #' + messages[0].seq
  }
  if (messages?.length) return t('pickerCount', { n: messages.length }) + ` · #${messages[0].seq}–#${messages.at(-1).seq}`
  if (view === 'markdown' && location?.startsWith('渲染稿 ')) return t('rendered') + ' ' + location.slice(4)
  return location || t('selected')
}

// A saved draft is not part of a batch until explicitly added. Never fold
// those two counts into one, or display an idle zero in a toolbar.
export function queueLabel(t, drafts) {
  let staged = 0, saved = 0, pending = 0
  for (const d of drafts) {
    if (d.pending) pending++
    else if (d.staged) staged++
    else saved++
  }
  return [staged && `${t('unsent')} ${staged}`, saved && `${t('draft')} ${saved}`,
    pending && t('pendingCheck')].filter(Boolean).join(' · ')
}

// A read receipt may remove a row while its discussion is open. Keep the
// same source when possible, otherwise resume on the neighbouring row.
export function inboxReturnIndex(items, mark) {
  if (!items.length || !mark) return -1
  const same = items.findIndex(i => i.id === mark.id && keyOf(i.source) === mark.key)
  return same >= 0 ? same : Math.min(mark.index, items.length - 1)
}

export function inboxGroups(items) {
  return { unread: items.filter(i => i.unread.length), open: items.filter(i => !i.resolved),
    closed: items.filter(i => i.resolved) }
}

// Do not navigate to the next thread on receipt or resolution. Only an
// explicit click should expose a different author’s reply to read tracking.
export function nextUnread(items, source, id) {
  const key = keyOf(source)
  const start = items.findIndex(i => i.id === id && keyOf(i.source) === key)
  for (let step = 1; step <= items.length; step++) {
    const index = (start + step) % items.length
    if (index !== start && items[index].unread.length) return items[index]
  }
}

export function sourceName(app, source) {
  if (source.kind === 'file') return source.label
  return app.t('sourceChat') + ' · ' + (app.transport.chatTitle?.(source.key) || source.key.slice(-8))
}

export async function openInboxThread(app, origin, home, item) {
  const { source, id } = item
  const row = await app.change(source)
  if (app.panel() !== origin) return
  if (!row.threads.some(th => th.id === id)) throw Error(app.t('unknown'))
  const view = app.view(source, home.sessionId)
  app.show({ sessionId: home.sessionId, source, threadId: id, rect: home.rect, mode: 'thread',
    token: uuid(), label: sourceName(app, source), home, trigger: home.trigger,
    jump: view?.jump, valid: view?.valid })
}

// Long quotes keep their source coordinates, but the closed preview should
// not occupy the entire editor just because the selection contains newlines.
export function quotePreview(text) {
  if (text.length <= 120 && text.split('\n', 3).length < 3) return { text, clipped: false }
  const compact = text.trim().replace(/\s+/gu, ' ')
  const limit = /[\uD800-\uDBFF]/.test(compact[118]) ? 118 : 119
  return { text: compact.length > 120 ? compact.slice(0, limit).trimEnd() + '…' : compact, clipped: true }
}
