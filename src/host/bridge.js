// The DSH Connection owns credentials, the mount prefix, request IDs and framing.
// No direct fetch fallback: without the authenticated Host, nothing is submitted.
export const endpoint = 'margin-notes'

// Shared by the browser and Host. The grant stores exactly the JSON string
// the user chose to send, so lengths and pagination survive reloads.
export function validHistory(value) {
  const limit = 128 * 1024
  if (typeof value !== 'string' || value.length > limit || new TextEncoder().encode(value).length > limit) return false
  let rounds
  try { rounds = JSON.parse(value) } catch { return false }
  const message = s => typeof s === 'string' && s.length <= 6000 && !!s.trim()
  return Array.isArray(rounds) && rounds.length <= 32 && rounds.every(round =>
    round && typeof round === 'object' && Object.keys(round).length === 2 &&
    Object.hasOwn(round, 'question') && Object.hasOwn(round, 'replies') && message(round.question) &&
    Array.isArray(round.replies) && round.replies.length <= 240 && round.replies.every(message)
  ) && JSON.stringify(rounds) === value
}

// The browser translates by code; do not change Host error or retry semantics.
function connectionError() {
  return Object.assign(new Error('Could not verify the review receipt.'), { code: 'margin-notes/connection' })
}

export function createBridge(ctx) {
  async function call(op, sessionId, reviewId, fields = {}) {
    let result
    try {
      result = await ctx.connection.rpc.call('/api', endpoint,
        { op, sessionId, reviewId, ...fields }, AbortSignal.timeout(20_000))
    } catch {
      // The server may already have committed. Never retry or change targets here.
      throw connectionError()
    }
    if (result?.ok !== true) {
      const error = new Error(result?.error?.message || 'Review service unavailable.')
      error.code = result?.error?.code ?? 'margin-notes/connection'
      throw error
    }
    const value = result.value
    if (!value || value.sessionId !== sessionId || value.reviewId !== reviewId || value.op !== op ||
        (op === 'poll' && (!Array.isArray(value.replies) || !Array.isArray(value.progress)))) {
      throw connectionError()
    }
    return value
  }

  return {
    async profile() {
      const { scope } = await call('profile')
      if (!/^[0-9a-f-]{36}$/.test(scope)) throw connectionError()
      return scope
    },
    async git(sessionId, path) {
      return (await call('git', sessionId, undefined, { path })).comparison ?? null
    },
    async submit(sessionId, review, { restricted = false } = {}) {
      // Only the explicit selection, note and shared context may cross. Never forward
      // a UI object (which can contain anchors, private drafts or entire threads).
      const { reviewId, summary, items } = review
      return call('submit', sessionId, reviewId, { restricted, summary,
        items: items.map(({ itemId, text, quote, location, label, history }) =>
          ({ itemId, text, quote, location, label, ...(history === undefined ? {} : { history }) })) })
    },
    async poll(sessionId, reviewId) {
      return call('poll', sessionId, reviewId)
    },
    async updates(batches) {
      const checks = batches.map(({ sessionId, id, count }) => ({ sessionId, reviewId: id, count }))
      const { changed } = await call('updates', undefined, undefined, { checks })
      const known = new Set(checks.map(c => c.reviewId))
      if (!Array.isArray(changed) || !changed.every(id => known.has(id))) {
        throw connectionError()
      }
      return changed
    },
    async revoke(sessionId, reviewId) {
      return call('revoke', sessionId, reviewId)
    },
  }
}
