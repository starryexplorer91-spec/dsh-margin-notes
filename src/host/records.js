import { createHash } from 'node:crypto'
import { validHistory } from './bridge.js'

export class ReviewError extends Error {
  constructor(code, message) {
    super(message)
    this.code = 'margin-notes/' + code
  }
}

export function check(ok, message = '批注参数无效。', code = 'invalid') {
  if (!ok) throw new ReviewError(code, message)
}

export function allowed(ok) {
  check(ok, '评审不可用：请确认会话、授权范围和有效期。', 'unavailable')
}

export function fields(value, names) {
  check(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).every(key => names.includes(key)))
}

export function id(value) {
  check(typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}$/.test(value), '编号无效。')
  return value
}

export function string(value, limit, blank = false) {
  check(typeof value === 'string' && value.length <= limit && (blank || value.trim()),
    '批注字段为空或超过长度限制，请缩小范围。')
  return value
}

// IDs never become path fragments, even on DSH's per-record JSON backend.
export const digest = value => createHash('sha256').update(value).digest('hex')
export const expiresIn = 30 * 24 * 60 * 60 * 1000
export const partSize = 1024
export const partId = (itemId, index) => itemId + '#' + (index + 1)
export const maxItems = 80
const MiB = 1024 * 1024

export function reviewOf({ reviewId, summary, items }) {
  check(Array.isArray(items) && items.length && items.length <= maxItems, '每轮请提交 1–80 条批注。')
  const result = { reviewId: id(reviewId), summary: string(summary, 6000, true), items: items.map(item => {
    fields(item, ['itemId', 'text', 'quote', 'location', 'label', 'history'])
    const { itemId, text, quote, location, label } = item
    check(typeof quote === 'string' && quote.length <= MiB && Buffer.byteLength(quote) <= MiB && quote.trim(),
      '引文为空或超过 1 MiB，请缩小选区。')
    const result = { itemId: id(itemId), text: string(text, 6000), quote,
      location: string(location, 2048, true), label: string(label, 2048, true) }
    if (Object.hasOwn(item, 'history')) {
      check(validHistory(item.history), '讨论历史格式无效或超过限制（32 轮、128 KiB）。')
      result.history = item.history
    }
    return result
  }) }
  check(new Set(result.items.map(item => item.itemId)).size === items.length, '评审项编号重复。')
  const bytes = result.items.reduce((n, item) =>
    n + Object.values(item).reduce((m, s) => m + Buffer.byteLength(s), 0), Buffer.byteLength(summary))
  check(bytes <= 1.5 * MiB, '评审超过 1.5 MiB，请分批提交。')
  return result
}

const timestamp = n => Number.isSafeInteger(n) && n >= 0

function parseGrant(row) {
  const { sessionId, reviewId, createdAt, sessionCreatedAt, restricted, revoked, itemIds } = row
  id(sessionId)
  id(reviewId)
  check(timestamp(createdAt) && timestamp(sessionCreatedAt) && typeof restricted === 'boolean')
  check(Array.isArray(itemIds) && (revoked === true || itemIds.length > 0) && itemIds.length <= maxItems)
  check(new Set(itemIds.map(id)).size === itemIds.length)
  if (revoked === true) check(row.review === undefined)
  else {
    check(revoked === false)
    const review = reviewOf(row.review)
    check(review.reviewId === reviewId && review.items.length === itemIds.length &&
      review.items.every((item, index) => item.itemId === itemIds[index]))
    return { sessionId, reviewId, createdAt, sessionCreatedAt, restricted, revoked, itemIds, review }
  }
  return { sessionId, reviewId, createdAt, sessionCreatedAt, restricted, revoked, itemIds }
}

export function sourcesOf(sources = [], itemId, reads) {
  check(Array.isArray(sources) && sources.length <= 12 && new Set(sources).size === sources.length)
  for (const source of sources) {
    check(typeof source === 'string' && source.startsWith(itemId + '#') && reads.includes(source),
      '出处必须是本条引文已交付的 partId。')
  }
  return sources
}

function parseActivity(state) {
  const { sessionId, reviewId, reads, replies, checkpoints } = state
  id(sessionId)
  id(reviewId)
  check([reads, replies, checkpoints].every(Array.isArray))
  check(new Set(reads).size === reads.length && reads.every(s =>
    typeof s === 'string' && /^[A-Za-z0-9][A-Za-z0-9_.:-]{0,127}#[1-9][0-9]{0,3}$/.test(s)))
  for (const reply of replies) {
    fields(reply, ['itemId', 'replyId', 'createdAt', 'body', 'sources'])
    id(reply.replyId)
    string(reply.body, 6000)
    check(timestamp(reply.createdAt) && Array.isArray(reply.sources))
    sourcesOf(reply.sources, id(reply.itemId), reads)
  }
  for (const checkpoint of checkpoints) {
    fields(checkpoint, ['itemId', 'partId', 'findings', 'sources'])
    string(checkpoint.findings, 512)
    check(Array.isArray(checkpoint.sources))
    sourcesOf([checkpoint.partId], id(checkpoint.itemId), reads)
    sourcesOf(checkpoint.sources, checkpoint.itemId, reads)
  }
  check(new Set(checkpoints.map(p => p.partId)).size === checkpoints.length)
  return { sessionId, reviewId, reads, replies, checkpoints }
}

// storageDomain calls valueSchema.parse at load time. Fail closed on corrupt
// authoritative records; do not let a changed schema silently reset grants.
export const domainSpec = {
  name: 'margin_notes', version: 1, layout: 'per-record',
  tables: {
    profiles: { valueSchema: { parse: row => ({ scope: id(row.scope) }) } },
    grants: { valueSchema: { parse: parseGrant } },
    activity: { valueSchema: { parse: parseActivity } },
  },
}
