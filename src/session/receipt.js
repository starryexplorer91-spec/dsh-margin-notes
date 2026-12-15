// Fold only durable log entries. The live stream, raw request, attempts, usage,
// reasoning and tool outputs are never alternative sources of an answer.
const ambiguous = reason => ({ status: 'ambiguous', reason })
const failed = reason => ({ status: 'failed', reason })
const mixed = () => ambiguous('本轮还有其他输入或消息已被编辑，请在原会话核对。')
const incomplete = () => ambiguous('回执缺少完整轮次或唯一的最终答复，请在原会话核对。')

function finalOutcome(turn) {
  if (turn.invalid || !turn.end) return incomplete()
  const kind = turn.end.reason?.kind
  if (kind !== 'completed') {
    return failed(kind === 'max-tokens' ? '回复达到上下文或输出限制。' : '本轮评审已停止或执行失败。')
  }
  if (turn.inputs !== 1 || !turn.admitted) return mixed()
  const reply = turn.reply
  if (!reply || reply.interrupted || !turn.stepEnded) return incomplete()
  const message = reply.message
  if (message?.role !== 'assistant' || message.source?.kind !== 'model' || !Array.isArray(message.content)) {
    return incomplete()
  }
  if (message.content.some(block => block.type === 'tool-call')) return incomplete()
  const body = message.content.filter(block => block.type === 'text' && typeof block.text === 'string')
    .map(block => block.text).join('')
  return body.trim() ? { status: 'completed', body } : incomplete()
}

/**
 * A user RPC can be queued long before a turn starts. An Inbox edit keeps its
 * rpcId and message id, and steering moves it into someone else's turn. Track
 * the original slot through normalized splices, including pre-step failures
 * that claim the input but never append a user/message.
 */
export function receipt(window, requestId) {
  const ours = message => message?.source?.kind === 'user' && message.source.rpcId === requestId
  let original, current, owner
  let slot = -1
  let admitted = false
  for (const entry of window.entries) {
    if (entry.type !== 'event') continue
    const { type, seq, data, surfaceOp } = entry.event
    if (type === 'turn/start') {
      if (current) current.invalid = true
      current = { number: data.turn, inputs: 0, seq: seq - 1 }
    }
    if (current) {
      if (seq !== current.seq + 1) current.invalid = true
      current.seq = seq
    }
    if (type === 'agent/inbox/spliced') {
      const { target, start, inserted, removedCount = 0, outcome } = data
      const index = inserted.findIndex(ours)
      if (target === 'next-turn' && slot >= start) {
        if (slot < start + removedCount) {
          slot = -1
          if (index >= 0) return { outcome: mixed() }
          if (outcome === 'canceled') return { outcome: failed('排队中的评审已被移除或改为插话。') }
          if (!current) return { outcome: incomplete() }
          owner = current
        } else slot += inserted.length - removedCount
      }
      if (index >= 0) {
        if (original || target !== 'next-turn' || inserted.filter(ours).length !== 1) return { outcome: mixed() }
        original = inserted[index]
        slot = start + index
      }
    }
    if (type === 'user/message' && surfaceOp === 'append') {
      // Runtime snapshots are ordinary DSH bookkeeping, not another user. An
      // unrecognized producer may be a scheduled request or a relayed message.
      if (current && data.source?.kind !== 'runtime-context') current.inputs++
      if (ours(data)) {
        if (!current) return window.hasMore ? { older: true } : { outcome: incomplete() }
        if (admitted || (owner && owner !== current) || current.step !== 1) return { outcome: mixed() }
        if (original && (original.id !== data.id || original.content?.length !== 1 || data.content?.length !== 1
          || original.content[0].type !== 'text' || data.content[0].type !== 'text'
          || original.content[0].text !== data.content[0].text)) return { outcome: mixed() }
        owner = current
        admitted = owner.admitted = true
      }
    }
    if (!current) continue
    if (type === 'step/start') {
      if (data.turn !== current.number || data.step !== (current.step ?? 0) + 1) current.invalid = true
      current.step = data.step
      current.stepEnded = false
      current.reply = undefined
    } else if (type === 'assistant/message' && surfaceOp === 'append') {
      if (data.turn !== current.number || data.step !== current.step || current.reply || current.stepEnded) {
        current.invalid = true
      }
      current.reply = data
    } else if (type === 'step/end') {
      if (data.turn !== current.number || data.step !== current.step) current.invalid = true
      current.stepEnded = true
    } else if (type === 'turn/end') {
      if (data.turn !== current.number) current.invalid = true
      current.end = data
      current = undefined
    }
  }
  if (!original && window.hasMore) return { older: true }
  if (owner && (owner.end || owner.invalid)) return { outcome: finalOutcome(owner) }
  return { found: Boolean(owner || original) }
}
