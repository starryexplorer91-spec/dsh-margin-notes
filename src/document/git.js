import { locate } from './text.js'

const header = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/
const offset = (line, count) => Number(line) - (count ? 1 : 0)

// Keep each run of +/- lines separate: a Git hunk can also contain an
// unrelated edit a few lines away. Do not expose its heading or file paths.
export function parsePatch(patch) {
  if (!patch || patch.length > 1024 * 1024 || !patch.endsWith('\n')) return []
  const lines = patch.slice(0, -1).split('\n'), hunks = []
  if (lines.length > 32000) return []
  let i = 0
  while (i < lines.length) {
    const match = header.exec(lines[i++])
    if (!match) return []
    const n = Number(match[2] ?? 1), m = Number(match[4] ?? 1)
    const from = offset(match[1], n), to = offset(match[3], m)
    if (![from, to, n, m].every(v => Number.isSafeInteger(v) && v >= 0 && v <= 1048576)) return []
    const before = [], after = [], edits = [], context = []
    let edit
    while (i < lines.length && !lines[i].startsWith('@@ ')) {
      const line = lines[i++], op = line[0]
      if (line === '\\ No newline at end of file') continue
      if (op !== ' ' && op !== '-' && op !== '+') return []
      const text = line.slice(1).replace(/\r$/, '')
      if (op === ' ') { context.push(text); edit = undefined }
      else if (!edit) {
        edit = { from: from + before.length, to: to + after.length, before: [], after: [] }
        edits.push(edit)
      }
      if (op !== '+') { before.push(text); edit?.before.push(text) }
      if (op !== '-') { after.push(text); edit?.after.push(text) }
    }
    if (before.length !== n || after.length !== m || !edits.length) return []
    hunks.push({ from, to, before, after, edits, context })
  }
  return hunks
}

const normalized = text => text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
const raw = lines => lines.join('\n')
const identity = s => s

function projected(edit, project) {
  const before = raw(edit.before), after = raw(edit.after)
  if (before.length + after.length > 65536 || before === after) return null
  return { ...edit, left: project(before), right: project(after) }
}

// Restrict the disclosure to actual change blocks containing this selection.
// A short ambiguous match is not evidence that an edit belongs to the note.
export function relatedEdits(hunks, selection, markdown = identity) {
  const project = selection.view === 'markdown' ? markdown : identity
  const quote = selection.text.trim()
  const edits = hunks.flatMap(h => h.edits)
  if (!quote || edits.length > 250) return []
  const matches = s => {
    if (quote.includes('\n')) return s.includes(quote) || (s.trim().length > 1 && quote.includes(s.trim()))
    if (typeof selection.prefix !== 'string' || typeof selection.suffix !== 'string') return s.includes(quote)
    // The same word in an unrelated sentence is not enough: match the visible
    // flanks on its line, even when the surrounding hunk contains other edits.
    const left = selection.prefix.split('\n').at(-1), right = selection.suffix.split('\n')[0]
    return s.includes(left + selection.text + right)
  }
  const result = []
  for (const edit of edits) {
    if (edit.before.length + edit.after.length > 120) continue
    const p = projected(edit, project)
    if (p && (matches(p.left) || matches(p.right))) result.push(edit)
  }
  return result.length > 12 || (result.length > 1 && !quote.includes('\n')) ? [] : result
}

async function sha(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('')
}

// Reverse the verified hunks in memory solely to check the saved anchor on
// HEAD. Never save the reconstructed text, the patch or a replacement quote.
async function baseText(work, hunks, digest) {
  const lines = work.split('\n')
  if (lines.at(-1) === '') lines.pop()
  const result = []
  let i = 0
  for (const h of hunks) {
    if (i > h.to || h.to > lines.length || h.from !== result.length + h.to - i) return
    while (i < h.to) result.push(lines[i++])
    for (const line of h.after) if (lines[i++] !== line) return
    for (const line of h.before) result.push(line)
  }
  while (i < lines.length) result.push(lines[i++])
  const before = normalized(raw(result))
  if (await sha(before) === digest) return before
  if (await sha(before + '\n') === digest) return before + '\n'
}

function unique(text, fragment) {
  if (!fragment.trim()) return -1
  const first = text.indexOf(fragment)
  return first >= 0 && text.indexOf(fragment, first + 1) < 0 ? first : -1
}

function span(text, at, fragment, numbered) {
  if (!fragment.trim()) return
  let start = 0
  if (numbered) {
    for (let i = 0; i < at; i++) {
      start = text.indexOf('\n', start) + 1
      if (!start) return
    }
    if (!text.startsWith(fragment, start)) return
  } else start = unique(text, fragment)
  if (start >= 0) return { start, end: start + fragment.length }
}

// An explicit jump may flash a verified changed line, not move a pin,
// replace its saved quote, or make the note eligible to send again.
export async function gitLocation(index, source, selection, comparison, markdown = identity) {
  if (!index.eof || !comparison || index.view !== selection.view || !globalThis.crypto?.subtle) return null
  const work = normalized(source)
  if (work.length > 1048576 || await sha(work) !== comparison.workHash) return null
  const hunks = parsePatch(comparison.patch)
  if (!hunks.length) return null
  const base = await baseText(work, hunks, comparison.baseHash)
  if (base === undefined) return null
  const numbered = selection.view === 'source'
  const project = numbered ? identity : markdown
  if (project(work) !== index.text) return null
  const original = project(base)
  const old = locate({ view: index.view, text: original, stamps: new Map(), eof: true }, selection)
  if (!old) return null
  const quote = selection.text
  // A neighbouring edit can break a flank while leaving the quote intact.
  // Require evidence in a Git context row, not merely the same word at a
  // new location after the original was deleted.
  const moved = unique(index.text, quote)
  if (moved >= 0 && unique(original, quote) === old.start &&
      hunks.some(h => h.context.some(line => line.includes(quote)))) {
    return { start: moved, end: moved + quote.length }
  }
  const edits = relatedEdits(hunks, selection, markdown)
  if (edits.length !== 1) return null
  const edit = projected(edits[0], project)
  if (edit.after.length > 12 || edit.before.length > 12 || edit.right.length > 4096) return null
  const previous = span(original, edit.from, edit.left, numbered)
  if (!previous || previous.start >= old.end || previous.end <= old.start) return null
  return span(index.text, edit.to, edit.right, numbered) ?? null
}
