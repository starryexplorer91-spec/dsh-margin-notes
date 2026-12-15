import { noteError } from './errors.js'
import { keyOf, size } from './records.js'

const ttl = 30 * 86400000
const maxBytes = 128 * 1024

// Only completed questions and their published replies from this exact thread.
// Exclude the old batch brief: it may give instructions for unrelated selections.
export function historyPlan(record, source, drafts, target, sessionId, now = Date.now()) {
  const recipient = target === 'current' ? sessionId : target
  const plan = { source: keyOf(source), sessionId, recipient, pieces: [], count: 0, omitted: 0, different: false }
  const batches = new Map(record.batches.map(b => [b.id, b]))
  const threads = new Map(record.threads.map(th => [th.id, th]))
  for (const draft of drafts) {
    const thread = draft.threadId && threads.get(draft.threadId)
    if (!thread || thread.resolved || draft.selection.text !== thread.selection.text) continue
    const turns = []
    let bytes = 2
    for (let i = thread.entries.length - 1; i >= 0; i--) {
      const entry = thread.entries[i], batch = batches.get(entry.batchId)
      if (batch?.revoked || !batch?.sessionId || !Number.isSafeInteger(batch.createdAt) ||
        now - batch.createdAt >= ttl || !entry.replies.length) { plan.omitted++; continue }
      const question = entry.text, replies = entry.replies.map(r => r.body)
      const turn = { question, replies }
      bytes += size(JSON.stringify(turn)) + (turns.length ? 1 : 0)
      // Never clip a question or silently substitute an older recommendation.
      if (turns.length >= 32 || bytes > maxBytes || replies.length > 240 ||
        [question, ...replies].some(s => typeof s !== 'string' || !s.trim() || s.length > 6000)) {
        plan.omitted += i + 1
        break
      }
      if (target === 'temporary' || batch.sessionId !== recipient) plan.different = true
      turns.push(turn)
    }
    if (turns.length) {
      plan.count += turns.length
      plan.pieces.push({ id: draft.id, thread: thread.id, history: JSON.stringify(turns.reverse()) })
    }
  }
  return plan
}

// Persist exclusions on just the selected drafts. Navigation can remount the
// editor; a saved exclusion must not turn back into a default grant.
export function setHistoryChoice(row, drafts, omit) {
  const selected = new Set(drafts.filter(d => d.threadId).map(d => d.id))
  for (const d of row.drafts) {
    if (!selected.has(d.id) || d.pending || !d.staged) continue
    if (omit) d.omitHistory = true
    else delete d.omitHistory
  }
}

// An approval is in-memory only, bound to a recipient, file, draft and exact
// serialized preview. The controller re-derives it inside the IndexedDB write.
export function permitHistory(plan, confirmed = false) {
  if (!plan?.count) return
  if (plan.different && !confirmed) throw noteError('errConfirm')
  return JSON.stringify(plan)
}

export function checkHistory(permit, row, source, drafts, target, sessionId) {
  if (!permit) return
  if (drafts.some(d => row.drafts.find(item => item.id === d.id)?.omitHistory)) {
    throw noteError('errChanged')
  }
  const current = historyPlan(row, source, drafts, target, sessionId)
  if (permit !== JSON.stringify(current) || !current.count || new Set(drafts.map(d => d.id)).size !== drafts.length) {
    throw noteError('errChanged')
  }
  return new Map(current.pieces.map(p => [p.id, p.history]))
}
