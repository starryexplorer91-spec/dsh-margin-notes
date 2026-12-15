import { defaultLabel } from '../client/labels.js'
import { displayLocation, messageLabel } from '../client/location.js'
import MarkdownIt from 'markdown-it'

export const LIMIT = 1024 * 1024
export const STALE = defaultLabel('pickerStale')

// A title may itself be an excerpt of an unselected message.
export function chatSource(id, t = defaultLabel) {
  return { kind: 'chat', key: id, sessionId: id, label: t('sourceLabel') }
}

export function tooLong(text) {
  return text.length > LIMIT || (text.length > LIMIT / 3 && new TextEncoder().encode(text).length > LIMIT)
}

// No implicit session opens. Each operation must still hold the same live Provider generation.
export function access(ctx, id, expected) {
  if (!id) return null
  const binding = ctx.sessions.binding(id)
  if (!binding || binding.sessionId !== id || (expected && binding !== expected)) return null
  const state = binding.session.getSnapshot()
  if (state.sessionId !== id || state.removed || state.openState !== 'open' ||
    (state.subagent !== null && state.subagent?.address?.mode !== 'continuable')) return null
  const chat = ctx.uiConversation.binding(binding).target('chat').getSnapshot()
  return chat && { binding, state, chat }
}

// The controller's Chat projection (not the DOM or raw events) determines which
// rows are public. A settled step can still be work in progress or a tool preamble.
export function messageRef(node) {
  if (node?.target !== 'chat' || node.visibility !== 'visible' || !node.key) return null
  const { data, kind } = node
  let record, role
  if (kind === 'user' || kind === 'steering') {
    if (data?.source?.kind !== 'user' || !Array.isArray(data.content)) return null
    record = data
    role = 'user'
  } else if (kind === 'assistant-step') {
    record = data?.finalNode
    const turn = node.location?.turn
    if (!record || data.status !== 'settled' || record.interrupted ||
      turn?.status !== 'closed' || turn.end?.data?.reason?.kind !== 'completed') return null
    const closing = turn.data.get('turn-tail')?.closing?.finalNode
    if (closing?.seq !== record.seq || closing?.messageId !== record.messageId) return null
    role = 'assistant'
  } else return null
  const { messageId, seq } = record
  if (typeof messageId !== 'string' || !messageId || !Number.isSafeInteger(seq) || seq < 0) return null
  return { messageId, seq, role, nodeKey: node.key }
}

// Use the same transformations as the host's UserText: in particular, never
// recover raw credentials, reference paths or metadata from presentation nodes.
function userBody(data, evaluate, omitted) {
  const text = data.content.filter(b => b?.type === 'text' && typeof b.text === 'string' && !b.hidden && b.visibility !== 'hidden')
    .map(b => b.text).join('')
  if (!text) return ''
  const facts = { sessionLabels: data.referenceLabels, skillNames: data.skillNames }
  return evaluate({ text, facts }).map(part => {
    switch (part.id) {
      case 'text': return part.data.display ?? part.data.text
      case 'secret': return part.data.masked
      case 'quote': return part.data.text
      case 'session': case 'file': case 'folder': return part.data.label
      default: return omitted
    }
  }).join('')
}

// Parse to tokens ONLY. Neither HTML nor markdown destination attributes, alt
// strings, attachments or tool/reasoning blocks enter the excerpt.
const markdown = new MarkdownIt({ html: true })
function assistantBody(blocks) {
  const parts = []
  for (const block of blocks) {
    if (block.kind !== 'text' || block.hidden || block.visibility === 'hidden' || typeof block.text !== 'string') continue
    for (const token of markdown.parse(block.text, {})) {
      if (token.type === 'fence' || token.type === 'code_block') parts.push(token.content)
      else if (token.type === 'inline') {
        // An HTML wrapper can hide its child text, even though markdown-it
        // returns that text in separate tokens. Exclude such subtrees too.
        let htmlDepth = 0
        const text = token.children.map(t => {
          if (t.type === 'html_inline') {
            if (t.content.startsWith('</')) htmlDepth = Math.max(0, htmlDepth - 1)
            else if (/^<br\b/i.test(t.content) && !htmlDepth) return '\n'
            else if (/^<[a-z]/i.test(t.content) && !t.content.endsWith('/>') && !/^<(?:br|img|hr|input|wbr)\b/i.test(t.content)) htmlDepth++
            return ''
          }
          if (htmlDepth) return ''
          if (t.type === 'text' || t.type === 'code_inline') return t.content
          if (t.type === 'softbreak' || t.type === 'hardbreak') return '\n'
          return ''
        }).join('')
        if (text) parts.push(text)
      }
    }
  }
  return parts.join('\n')
}

export function displayBody(node, evaluate, omitted = '〔…〕') {
  const text = node.kind === 'assistant-step'
    ? assistantBody(node.data.finalNode.blocks)
    : userBody(node.data, evaluate, omitted)
  // Keep offsets compatible with a browser's read-only textarea.
  return text.replace(/\r\n?/g, '\n')
}

// The node store is a live reader even on old snapshots. Freeze only projected
// strings + durable identities; new appends must not expand a chosen range.
export function visibleRows(ctx, chat) {
  const evaluate = ctx.uiConversation.userText.createEvaluator()
  const seen = new Set()
  const rows = []
  for (const key of chat.order) {
    const node = chat.nodes.get(key)
    if (!node || node.key !== key) throw new Error(STALE)
    const ref = messageRef(node)
    if (!ref) continue
    if (seen.has(ref.messageId)) throw new Error(STALE)
    seen.add(ref.messageId)
    const text = displayBody(node, evaluate)
    if (text.trim()) rows.push({ ...ref, text })
  }
  return rows.sort((a, b) => a.seq - b.seq)
}

export function sameRef(left, right) {
  return !!left && !!right && left.messageId === right.messageId && left.role === right.role &&
    left.seq === right.seq && left.nodeKey === right.nodeKey
}

// Quote offsets are in selection.text; start/end are in the projected message.
// Only the included substrings survive this boundary, never the full row objects.
export function makeSelection(rows, { from, to, excluded, clips }, t = defaultLabel) {
  if (from == null || to == null) return null
  const chosen = rows.filter(r => r.seq >= from && r.seq <= to && !excluded.has(r.seq))
  if (!chosen.length) return null
  const messages = []
  let text = ''
  for (const { text: body, messageId, nodeKey, role, seq } of chosen) {
    const [start, end] = clips.get(seq) ?? [0, body.length]
    if (!(start >= 0 && start < end && end <= body.length)) return null
    const excerpt = body.slice(start, end)
    if (!excerpt.trim()) return null
    const ref = { messageId, nodeKey, role, seq, start, end }
    if (chosen.length > 1) text += (text ? '\n\n' : '') + messageLabel(ref, t) + '\n'
    const quoteStart = text.length
    text += excerpt
    messages.push({ ...ref, quoteStart, quoteEnd: text.length })
  }
  const location = displayLocation(t, { messages })
  return { text, location, messages, projection: 2 }
}

export function stillSelected(ctx, chat, selection) {
  const evaluate = ctx.uiConversation.userText.createEvaluator()
  // Excerpts predating projection 2 used a longer omission marker. Verify
  // against the original projection, never a looser text search or the raw data.
  if (selection.projection != null && selection.projection !== 2) return false
  const omitted = selection.projection === 2 ? '〔…〕' : '〔引用已省略〕'
  return selection.messages.every(ref => {
    const node = chat.nodes.get(ref.nodeKey)
    if (!sameRef(messageRef(node), ref)) return false
    return displayBody(node, evaluate, omitted).slice(ref.start, ref.end) === selection.text.slice(ref.quoteStart, ref.quoteEnd)
  })
}
