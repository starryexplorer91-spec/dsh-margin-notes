const SMALL_LIMIT = 2048
const INLINE_LIMIT = 12000
const RESERVE = 8192

// Text is charged at UTF-8 byte length. Attachments have model-dependent pricing
// and no safe fixed upper bound. A local accepted echo may also be in the Inbox.
function pendingCost(inbox, echoes) {
  const accounted = new Set()
  let cost = 0
  const encoder = new TextEncoder()
  for (const target of ['next-turn', 'next-step']) {
    for (const message of inbox?.[target] ?? []) {
      if (message.source?.rpcId) accounted.add(message.source.rpcId)
      cost += 256
      for (const block of message.content) {
        if (block.type !== 'text' || typeof block.text !== 'string') return Infinity
        cost += encoder.encode(block.text).length
      }
    }
  }
  for (const echo of echoes ?? []) {
    if (accounted.has(echo.requestId)) continue
    if (echo.attachments?.length) return Infinity
    cost += 256 + encoder.encode(echo.text).length
  }
  return cost
}

/** Conservative JS code-unit ceiling for the WHOLE next prompt, not each quote. */
export function inlineBudget({ contextPressure, modelSelection, inbox }, snapshot) {
  const { contextWindow, projectedTokens, pressureTokens } = contextPressure ?? {}
  const { next, lastUsed } = modelSelection ?? {}
  const switching = next && lastUsed && (next.model !== lastUsed.model || next.provider !== lastUsed.provider)
  // projectedTokens already includes the existing prompt, tools and surface.
  // It is an estimate; capacity and usage can be refreshed at different times.
  const used = projectedTokens ?? pressureTokens
  const pending = pendingCost(inbox, snapshot?.pendingSubmissions)
  const running = snapshot?.running === true
  const known = Number.isFinite(contextWindow) && Number.isFinite(used) && used >= 0
  const cap = !known || switching || running || projectedTokens == null ? SMALL_LIMIT : INLINE_LIMIT
  const free = Number.isFinite(contextWindow)
    ? contextWindow - (known ? used : 0) - RESERVE - (running ? 4096 : 0)
    : Infinity
  // Up to three UTF-8 bytes per UTF-16 code unit, including unpaired surrogates.
  // Unknown capacity never gets a large inline payload, even on a fresh session.
  return Math.max(0, Math.floor((Math.min(free, 3 * cap) - pending) / 3))
}
