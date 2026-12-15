import { endpointRect } from './selection.js'
import { locate, makeRange } from './text.js'

// Native custom highlights leave both the DOM and the user's Selection intact.
// The registry belongs to the whole document, so only release our own ranges.
export function paintRanges(win, ranges) {
  const registry = win.CSS?.highlights
  if (!registry || !win.Highlight) return null
  const groups = new Map()
  for (const { range, kind } of ranges) {
    const name = 'mn-doc-' + kind
    let group = groups.get(name)
    if (!group) {
      group = registry.get(name) ?? new win.Highlight()
      group.priority = { resolved: 0, posted: 1, pending: 2, active: 3 }[kind]
      groups.set(name, group)
      registry.set(name, group)
    }
    group.add(range)
  }
  return () => {
    for (const { range, kind } of ranges) groups.get('mn-doc-' + kind).delete(range)
    for (const [name, group] of groups) {
      if (!group.size && registry.get(name) === group) registry.delete(name)
    }
  }
}

// Only a deliberate jump may look up a completed, read discussion. Its
// temporary highlight is not a pin or a click target.
export const showMark = mark => !mark.resolved || mark.unread > 0

export function pinWidth(marks) {
  let digits = 2
  for (const mark of marks) if (showMark(mark)) digits = Math.max(digits, String(mark.number).length)
  return 8 + digits * 8
}

export function matchRanges(index, marks, activeSelection, pulse, hint) {
  const ranges = [], missing = []
  for (const mark of marks) {
    const active = mark.id === pulse?.id
    const visible = showMark(mark)
    if (!visible && !active) continue
    const range = makeRange(index, locate(index, mark.selection))
    if (!range) {
      missing.push(mark)
      const assisted = active && hint && makeRange(index, hint)
      if (assisted) ranges.push({ jumpOnly: mark.id, range: assisted, kind: 'active' })
    } else {
      const kind = active ? 'active'
        : mark.resolved ? 'resolved' : mark.pending ? 'pending' : 'posted'
      ranges.push(visible ? { mark, range, kind } : { jumpOnly: mark.id, range, kind })
    }
  }
  if (activeSelection) {
    const range = makeRange(index, locate(index, activeSelection))
    if (range) ranges.push({ range, kind: 'active' })
  }
  return { ranges, missing }
}

export function measure(port, ranges, fallback) {
  const pins = [], bands = []
  let target
  const frame = port.getBoundingClientRect()
  const y = port.scrollTop - frame.top
  const x = port.scrollLeft - frame.left
  for (const { mark, range, kind, jumpOnly } of ranges) {
    if (mark || jumpOnly) {
      const rect = endpointRect(range, true)
      if (rect) {
        const top = rect.top + y + (rect.height - 20) / 2, left = rect.left + x
        if (kind === 'active') target = { id: mark?.id ?? jumpOnly, top, left }
        if (mark) pins.push({ mark, kind, top, left })
      }
    }
    // Older WebViews lack CSS.highlights. Paint fragments outside the text
    // instead of splitting nodes or wrapping ranges across inline elements.
    if (fallback) for (const rect of range.getClientRects?.() ?? []) {
      if (!rect.width || !rect.height) continue
      const style = { top: rect.top + y, left: rect.left + x, width: rect.width, height: rect.height }
      bands.push({ kind, style })
    }
  }
  pins.sort((a, b) => a.top - b.top || a.left - b.left)
  let after = 0
  for (const pin of pins) {
    pin.badgeTop = Math.max(after, pin.top)
    after = pin.badgeTop + 22
  }
  return { pins, bands, target }
}

// A click on a highlighted word (not the tail of the same line) is also a
// shortcut to the discussion. Links, text selection and modifiers stay native.
export function hitMark(event, ranges) {
  const { target, button, clientX, clientY, altKey, metaKey, shiftKey, ctrlKey } = event
  if (button || altKey || metaKey || shiftKey || ctrlKey || target.closest('a[href]')) return
  if (!target.ownerDocument.getSelection()?.isCollapsed) return
  for (const { range, mark } of ranges) {
    if (!mark || !range.intersectsNode(target)) continue
    for (const r of range.getClientRects?.() ?? []) {
      if (clientY >= r.top && clientY <= r.bottom && clientX >= r.left && clientX <= r.right) return mark.id
    }
  }
}
