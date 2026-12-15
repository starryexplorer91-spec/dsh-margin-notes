import { access, messageRef, sameRef, stillSelected } from './messages.js'
import { messageLabel } from '../client/location.js'

const SOURCE = '[data-text-interaction-source]'
const SESSION = '[data-conversation-session]'
const ROW = '[data-chat-node-key]'
const EXCLUDE = [
  '[hidden]', '[inert]', '[aria-hidden="true"]', '[data-variant="think"]',
  '[data-chat-group-part="reasoning"]', '[data-turn-process-hidden="true"]',
  '[data-streaming="true"]', '[data-pending-steering]', '[data-submission-echo]',
  '[data-text-interaction-exclude]', '[data-secret]', '.sr-only', '.katex-mathml',
  'button', 'textarea', 'input', '[contenteditable="true"]',
].join(',')

const owner = node => node.nodeType === 1 ? node : node.parentElement
const sources = row => [...row.querySelectorAll(SOURCE)].filter(el => !el.closest(EXCLUDE) && el.closest(ROW) === row)

// Paths into this *one* source distinguish repeated words without capturing
// prefixes, suffixes, the underlying Markdown, or any unselected text.
function point(root, node, offset) {
  const path = [offset]
  for (let n = node; n !== root; n = n.parentNode) {
    path.unshift(Array.prototype.indexOf.call(n.parentNode.childNodes, n))
  }
  return path
}

function allowed(range, source) {
  if (range.collapsed || !source?.isConnected || source.closest(EXCLUDE)) return false
  for (const node of [range.startContainer, range.endContainer]) {
    const el = owner(node)
    if (el?.closest(SOURCE) !== source || el.closest(EXCLUDE)) return false
  }
  // Native quoting also supports reasoning and some controls. Do not inherit
  // that permission, and never widen a mixed range to a whole message.
  for (const el of source.querySelectorAll(EXCLUDE)) {
    if (range.intersectsNode(el)) return false
  }
  return true
}

export function pick(ctx, id, doc, nativeText) {
  const sel = doc.getSelection()
  if (!sel || sel.isCollapsed || sel.rangeCount !== 1) return null
  const range = sel.getRangeAt(0)
  const source = owner(range.startContainer)?.closest(SOURCE)
  const row = source?.closest(ROW)
  const flow = row?.closest('[data-chat-flow]')
  if (!flow || flow.closest(SESSION)?.dataset.conversationSession !== id || !allowed(range, source)) return null
  const current = access(ctx, id)
  if (!current) return null
  const node = current.chat.nodes.get(row.dataset.chatNodeKey)
  const ref = messageRef(node)
  if (!ref || ref.nodeKey !== row.dataset.chatNodeKey || node.kind !== row.dataset.chatFlowKind) return null
  const text = nativeText === undefined ? sel.toString() : nativeText
  if (!text?.trim()) return null
  const rects = range.getClientRects?.()
  const backwards = sel.focusNode === range.startContainer && sel.focusOffset === range.startOffset
  const rect = rects?.[backwards ? 0 : rects.length - 1] ?? range.getBoundingClientRect?.() ?? source.getBoundingClientRect()
  const anchor = {
    source: sources(row).indexOf(source),
    from: point(source, range.startContainer, range.startOffset),
    to: point(source, range.endContainer, range.endOffset),
  }
  return {
    binding: current.binding, flow, rect,
    selection: { text, location: messageLabel(ref), messages: [ref], anchor },
  }
}

export function samePick(a, b) {
  return !!a && !!b && a.binding === b.binding && a.flow === b.flow &&
    sameRef(a.selection.messages[0], b.selection.messages[0]) && a.selection.text === b.selection.text &&
    JSON.stringify(a.selection.anchor) === JSON.stringify(b.selection.anchor)
}

function restoreRange(row, { anchor, text }) {
  const source = sources(row)[anchor.source]
  if (!source) return null
  const range = row.ownerDocument.createRange()
  const nodeAt = path => path.slice(0, -1).reduce((node, index) => node.childNodes[index], source)
  range.setStart(nodeAt(anchor.from), anchor.from.at(-1))
  range.setEnd(nodeAt(anchor.to), anchor.to.at(-1))
  // Selection.toString() includes browser block separators, Range.toString() does not.
  const compact = str => str.replace(/\s+/gu, '')
  return allowed(range, source) && compact(range.toString()) === compact(text) ? range : null
}

// Verify an excerpt again just before sharing. Multi-row clips are checked
// against the live projection; a pinned DOM selection needs an exact match.
export function validSelection(ctx, id, selection, doc = document) {
  try {
    const current = access(ctx, id)
    if (!current || !selection.messages?.length) return false
    if (!selection.anchor) return stillSelected(ctx, current.chat, selection)
    const ref = selection.messages[0]
    if (!sameRef(messageRef(current.chat.nodes.get(ref.nodeKey)), ref)) return false
    const matching = [...doc.querySelectorAll(ROW)].filter(row =>
      row.dataset.chatNodeKey === ref.nodeKey && row.closest(SESSION)?.dataset.conversationSession === id &&
      !row.closest(EXCLUDE) && row.checkVisibility?.({ visibilityProperty: true }) !== false)
    return matching.length === 1 && !!restoreRange(matching[0], selection)
  } catch { return false }
}

function flash(row, range) {
  const view = row.ownerDocument.defaultView
  const target = range ? owner(range.startContainer) : row
  target.scrollIntoView({ block: 'center', inline: 'nearest' })
  if (range && view.CSS?.highlights && view.Highlight) {
    const highlight = new view.Highlight(range)
    const name = 'dsh-margin-chat'
    view.CSS.highlights.set(name, highlight)
    view.setTimeout(() => {
      if (view.CSS.highlights.get(name) === highlight) view.CSS.highlights.delete(name)
    }, 1800)
  } else {
    if (!view.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      target.animate?.([{ backgroundColor: 'var(--dsw-alias-interactive-bg-active)' }, { backgroundColor: 'transparent' }], 1100)
    }
  }
}

// A range jumps to its first included message. A single DOM quote requires a
// verified exact anchor; never search another message for the same phrase.
export async function jumpTo(ctx, id, selection, doc = document) {
  try {
    const ref = selection.messages?.[0]
    let current = access(ctx, id)
    if (!current || !ref || !Number.isSafeInteger(ref.seq) || ref.seq < 0) return false
    if (!current.chat.nodes.get(ref.nodeKey) && current.state.hasMore) {
      await current.binding.session.loadThrough(ref.seq)
      await new Promise(resolve => doc.defaultView.requestAnimationFrame(resolve))
      current = access(ctx, id, current.binding)
    }
    if (!current || !sameRef(messageRef(current.chat.nodes.get(ref.nodeKey)), ref)) return false
    const rows = [...doc.querySelectorAll(ROW)].filter(row =>
      row.dataset.chatNodeKey === ref.nodeKey && row.closest(SESSION)?.dataset.conversationSession === id &&
      !row.closest(EXCLUDE) && sources(row).length && row.checkVisibility?.({ visibilityProperty: true }) !== false)
    if (rows.length !== 1) return false
    const row = rows[0]
    const range = selection.anchor ? restoreRange(row, selection) : null
    if (selection.anchor ? !range : !stillSelected(ctx, current.chat, selection)) return false
    flash(row, range)
    return true
  } catch {
    // Stale Provider, altered markup or unavailable history.
    return false
  }
}
