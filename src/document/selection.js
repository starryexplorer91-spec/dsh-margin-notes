import { quoteRange } from './text.js'
import { zh } from './labels.js'

// A collapsed range gives the actual visual caret for bidi and wrapped text.
// Safari can return no caret box at element boundaries: use the corresponding
// outer edge of the first/last selected fragment rather than the entire block.
export function endpointRect(range, first) {
  const edge = range.cloneRange()
  edge.collapse(first)
  const caret = edge.getBoundingClientRect?.()
  if (caret?.height) return caret
  const fragments = range.getClientRects?.()
  const rect = fragments?.[first ? 0 : fragments.length - 1] ?? range.getBoundingClientRect?.()
  if (!rect?.height) return null
  const { DOMRect } = range.startContainer.ownerDocument.defaultView
  return new DOMRect(first ? rect.left : rect.right, rect.top, 0, rect.height)
}

export function watchSelection(getIndex, scrollport, select, warn) {
  const { root } = getIndex()
  const doc = root.ownerDocument
  const win = doc.defaultView
  let held = false, startedHere = false, shown = false, frame = 0
  let blocked = false
  const request = win.requestAnimationFrame?.bind(win) ?? win.setTimeout.bind(win)
  const cancel = win.cancelAnimationFrame?.bind(win) ?? win.clearTimeout.bind(win)

  function hide() {
    cancel(frame)
    frame = 0
    if (shown) select(null)
    shown = false
  }
  function dismiss() {
    held = false
    startedHere = false
    blocked = true
    hide()
  }
  function report() {
    frame = 0
    const selection = doc.getSelection()
    if (held || blocked || !selection || selection.isCollapsed || selection.rangeCount !== 1) return hide()
    const range = selection.getRangeAt(0)
    const inside = root.contains(range.startContainer)
    const endsInside = root.contains(range.endContainer)
    if (inside !== endsInside) {
      warn(zh.docRange)
      return hide()
    }
    const quote = quoteRange(getIndex(), range)
    if (!quote) return hide()
    const backwards = selection.direction === 'backward' ||
      (selection.focusNode === range.startContainer && selection.focusOffset === range.startOffset)
    const rect = endpointRect(range, backwards)
    if (!rect) return hide()
    shown = true
    select(quote, rect)
  }
  function changed() {
    if (held) return
    const selection = doc.getSelection()
    if (!selection || selection.isCollapsed || selection.rangeCount !== 1) return hide()
    if (blocked || frame) return
    frame = request(report)
  }
  function down(event) {
    held = true
    startedHere = event.button === 0 && root.contains(event.target)
    blocked = !startedHere
    if (startedHere) {
      warn('')
      hide()
    }
    // Do not close the parent action on its own pointerdown before its click.
  }
  function up() {
    if (!held) return
    held = false
    if (startedHere || shown) changed()
    startedHere = false
  }
  function keydown(event) {
    if (event.key === 'Escape') {
      if (shown) event.preventDefault()
      warn('')
      dismiss()
    } else if (event.shiftKey || root.contains(event.target)) blocked = false
  }
  function scroll() {
    if (shown && !held) hide()
  }
  const events = [
    [doc, 'selectionchange', changed], [doc, 'keydown', keydown],
    [doc, 'pointerdown', down], [doc, 'mousedown', down],
    [win, 'pointerup', up], [win, 'mouseup', up], [win, 'pointercancel', dismiss],
    [win, 'blur', e => { if (e.target === win) dismiss() }], [win, 'resize', scroll], [scrollport, 'scroll', scroll],
  ]
  for (const [target, name, fn] of events) target.addEventListener(name, fn, true)
  return () => {
    for (const [target, name, fn] of events) target.removeEventListener(name, fn, true)
    hide()
  }
}
