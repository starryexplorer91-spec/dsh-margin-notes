// Positions always refer to the visible projection, in UTF-16 code units
// [start, end). Source uses LF; Markdown has paragraph boundaries but no
// markup, generated numbers, alt URLs, application controls or hidden data.
export const BLOCK = 'p,li,pre,h1,h2,h3,h4,h5,h6,th,td'
const CONTEXT = 32

const cell = tag => tag === 'td' || tag === 'th'
const compact = tag => tag === 'li' || cell(tag)
export function separator(a, b) {
  if (!a || a === b) return ''
  if (cell(a.localName) && cell(b.localName) && a.parentNode === b.parentNode) return '\t'
  return compact(a.localName) || compact(b.localName) ? '\n' : '\n\n'
}

// A change detector for repeated identical passages, never an authorization
// or integrity check. Revalidate the actual quote and both flanks as well.
function stamp(text, length) {
  let hash = 2166136261
  for (let i = 0; i < length; ++i) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619)
  return hash >>> 0
}

export function indexText(root, view, eof = true) {
  const walker = root.ownerDocument.createTreeWalker(root, 4 /* SHOW_TEXT */)
  const runs = []
  const byNode = new WeakMap()
  const pieces = []
  let offset = 0, previous
  for (let node; (node = walker.nextNode());) {
    if (!node.length) continue
    const block = view === 'source' ? root : node.parentElement.closest(BLOCK) ?? root
    const gap = separator(previous, block)
    previous = block
    pieces.push(gap, node.data)
    offset += gap.length
    const run = { node, start: offset, end: offset + node.length }
    runs.push(run)
    byNode.set(node, run)
    offset = run.end
  }
  const text = pieces.join('')
  const lines = [0]
  for (let i = text.indexOf('\n'); i >= 0; i = text.indexOf('\n', i + 1)) lines.push(i + 1)
  const stamps = new Map([[text.length, stamp(text, text.length)]])
  return { root, view, runs, byNode, text, lines, stamps, eof }
}

// First matching index in a sorted array; the DOM and text order coincide.
function lowerBound(list, test) {
  let lo = 0, hi = list.length
  while (lo < hi) {
    const mid = (lo + hi) >>> 1
    if (test(list[mid])) hi = mid
    else lo = mid + 1
  }
  return lo
}

function offsetOf(index, node, offset, isEnd) {
  const entry = index.byNode.get(node)
  if (entry) return entry.start + offset
  // Native select-all and double-click can produce Element boundary points.
  // Snap inward, never outward across a synthesized paragraph separator.
  const caret = index.root.ownerDocument.createRange()
  caret.setStart(node, offset)
  caret.collapse(true)
  const i = lowerBound(index.runs, r => caret.comparePoint(r.node, 0) >= 0)
  return isEnd ? index.runs[i - 1]?.end ?? 0 : index.runs[i]?.start ?? index.text.length
}

function lineColumn(lines, pos) {
  const line = lowerBound(lines, n => n > pos)
  return line + ':' + (pos - lines[line - 1] + 1)
}

export function quoteRange(index, range) {
  const { root, text, lines, view, stamps } = index
  if (range.collapsed || !root.contains(range.startContainer) || !root.contains(range.endContainer)) return null
  const start = offsetOf(index, range.startContainer, range.startOffset, false)
  const end = offsetOf(index, range.endContainer, range.endOffset, true)
  const quote = text.slice(start, end)
  if (!quote.trim()) return null
  const from = lineColumn(lines, start)
  const to = lineColumn(lines, end - 1)
  return {
    text: quote, view, start, end,
    prefix: text.slice(Math.max(0, start - CONTEXT), start),
    suffix: text.slice(end, end + CONTEXT),
    extent: text.length, stamp: stamps.get(text.length), partial: !index.eof,
    location: (view === 'markdown' ? 'Preview ' : 'L') + from + (from === to ? '' : '–' + to),
  }
}

// Do not guess by nearest offset when the file changes. Unchanged cumulative
// pages can verify the original offset even with identical repeated context.
// On edits we require a unique exact quote + both short context windows.
export function locate(index, selection) {
  const { view, text, stamps } = index
  if (selection?.view !== view || typeof selection.text !== 'string' || !selection.text.trim()) return null
  const { text: quote, start, end, extent, stamp: oldStamp, prefix, suffix } = selection
  if (typeof prefix !== 'string' || typeof suffix !== 'string'
    || !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || !Number.isSafeInteger(extent)
    || start < prefix.length || end !== start + quote.length || end + suffix.length > extent) return null
  const anchored = prefix + quote + suffix
  const comparable = selection.partial ? extent <= text.length : index.eof && extent === text.length
  if (comparable && text.startsWith(anchored, start - prefix.length)) {
    if (!stamps.has(extent)) stamps.set(extent, stamp(text, extent))
    if (stamps.get(extent) === oldStamp) return { start, end }
  }
  if (!index.eof) return null // unseen pages may contain another match
  const at = text.indexOf(anchored)
  if (at < 0 || text.indexOf(anchored, at + 1) !== -1) return null
  const moved = at + prefix.length
  return { start: moved, end: moved + quote.length }
}

export function makeRange(index, position) {
  if (!position) return null
  const { runs, root } = index
  const { start, end } = position
  const a = runs[lowerBound(runs, r => r.end > start)]
  const b = runs[lowerBound(runs, r => r.end >= end)]
  if (!a || !b || start < a.start || end <= b.start) return null
  const range = root.ownerDocument.createRange()
  range.setStart(a.node, start - a.start)
  range.setEnd(b.node, end - b.start)
  return range
}
