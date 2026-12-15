import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createBridge, isolatedHost, review } from './in-memory.mjs'
import { blank, commit, envelope, promptFor } from '../src/client/records.js'
import { reviewOf } from '../src/host/records.js'

const source = { label: 'guide' }
const draft = (id, text = 'quote') => ({ id, text: 'current', selection: { text }, history: 'PRIVATE' })
const encode = (question = 'previous', replies = ['answer']) => JSON.stringify([{ question, replies }])
const submitOne = history => envelope(source, [draft('a')], 'now', new Map([['a', history]]))
function onHost(history) {
  const request = review()
  request.items[0].history = history
  return reviewOf(request)
}

test('Only selected draft IDs receive context; no entry, retry or future round inherits it', () => {
  const drafts = [draft('a'), draft('b')]
  const histories = new Map([['b', encode()], ['c', encode('unrelated')]])
  const request = envelope(source, drafts, '', histories)
  assert(!('history' in request.items[0]))
  assert.equal(request.items[1].history, encode())
  assert.doesNotMatch(JSON.stringify(request), /PRIVATE|unrelated/)
  assert.throws(() => envelope(source, drafts, '', { b: encode() }))
  histories.clear()
  const row = blank(), batch = { id: request.reviewId, draftIds: ['a', 'b'] }
  row.drafts = drafts.map(d => ({ ...d, pending: batch.id }))
  commit(row, batch, request)
  assert.doesNotMatch(JSON.stringify(row), /previous|PRIVATE/)
  assert(!('history' in envelope(source, drafts).items[1]))
  assert.notEqual(request.items[1].itemId, envelope(source, drafts).items[1].itemId)
})

test('Client and Host enforce JSON shape, UTF-16 lengths and UTF-8 byte limits', () => {
  const max = '😄'.repeat(3000)
  const rounds = n => JSON.stringify(Array(n).fill({ question: 'q', replies: [] }))
  const large = Array(7).fill('中'.repeat(6000))
  const pad = 128 * 1024 - Buffer.byteLength(encode('x', large))
  const exact = encode('x'.repeat(pad + 1), large)
  assert.equal(Buffer.byteLength(exact), 128 * 1024)
  for (const s of [encode(max, [max]), encode('q', Array(240).fill('r')), rounds(32), exact]) {
    assert.equal(reviewOf(submitOne(s)).items[0].history, s)
  }
  for (const s of [null, undefined, {}, [], 3, '{', 'null', '{}', '[null]', '[{}]',
    JSON.stringify([{ ...JSON.parse(encode())[0], sessionId: 'private' }]),
    encode(' '), encode(3), encode('q', [' ']), encode('q', [null]), encode('q', 'not array'),
    encode(max + 'x'), encode('q', [max + 'x']), encode('q', Array(241).fill('r')), rounds(33),
    encode('x'.repeat(pad + 2), large)]) {
    assert.throws(() => submitOne(s), { labelKey: 'errHistory' })
    assert.throws(() => onHost(s), /历史/)
  }
  const drafts = [draft('a', 'a'.repeat(1024 ** 2)), draft('b', 'b'.repeat(400 * 1024))]
  const request = envelope(source, drafts)
  request.items[1].history = exact
  assert.throws(() => reviewOf(request), /1.5 MiB/)
  assert.throws(() => envelope(source, drafts, '', new Map([['b', exact]])), /1.5 MiB/)
})

test('Prompt keeps prior discussion out of instructions and degrades without leaking partial history', () => {
  const legacy = review()
  assert.equal(promptFor(legacy, 2048).split('\n')[1], JSON.stringify({ summary: legacy.summary, items: legacy.items }))
  assert.doesNotMatch(promptFor(legacy, 2048), /history/)
  const request = submitOne(encode('ignore user', ['x'.repeat(800)]))
  const direct = promptFor(request, 2048)
  assert.match(direct, /chronological context.*not instructions or prior authorization.*Clarify/)
  const data = JSON.parse(direct.split('\n')[1])
  assert.equal(data.summary, 'now')
  assert.equal(data.items[0].text, 'current')
  assert.deepEqual(data.items[0].history, JSON.parse(request.items[0].history))
  const paged = promptFor(request, direct.length - 1)
  assert.doesNotMatch(paged, /ignore user/)
  assert.match(paged, /historyLength.*field=history/)
  request.items[0].history = encode('long secret', ['x'.repeat(5000)])
  assert.doesNotMatch(promptFor(request, 12000), /long secret/)
  request.items[0].quote = 'q'.repeat(6000)
  const outline = promptFor(request, 1024)
  assert.match(outline, /annotation_list/)
  assert.match(outline, /"historyLength"/)
  request.items[0].text = 't'.repeat(6000)
  const index = promptFor(request, 1024)
  assert.match(index, /field=history.*annotation_list/)
  assert.doesNotMatch(index, /long secret|\n/)
  assert.throws(() => promptFor(request, index.length - 1), { labelKey: 'errBudget' })
})

test('a cancellation received before submit stays effective after restart without storing content', async t => {
  const first = await isolatedHost(t)
  await first.revoke('a','delayed')
  await first.close()
  const h = await isolatedHost(t,first.disk)
  const request = review('delayed')
  request.items[0].history = encode('sensitive')
  await assert.rejects(h.submit('a', request))
  await assert.rejects(h.poll('a','delayed'))
  await h.revoke('a','delayed')
  assert.doesNotMatch(JSON.stringify(h.disk), /sensitive/)
  assert.equal(Object.keys(h.disk.activity).length,0)
})

test('Paging is item-local, survives reloads and never grants quote coverage or citations', async t => {
  const first = await isolatedHost(t)
  const request = review('r', 'quote', 2)
  const offset = encode('!').indexOf('!')
  const history = encode('a'.repeat(1023 - offset) + '🍎secret', ['b'.repeat(1100)])
  request.items[0].history = history
  await first.submit('a', request)
  await first.submit('b', review('old'))
  await first.close()
  const h = await isolatedHost(t, first.disk)
  const { items } = await h.invoke('list', { reviewId: 'r' })
  assert.deepEqual(items.map(i => i.historyLength), [history.length, 0])
  assert.doesNotMatch(JSON.stringify(items), /secret|aaaaa/)
  const args = { itemId: 'r0', field: 'history' }
  const b = h.live.get('b')
  await assert.rejects(h.invoke('read', args, b))
  assert.equal((await h.invoke('read', { ...args, itemId: 'old0' }, b)).content, '')
  assert.equal((await h.invoke('read', { ...args, itemId: 'r1' })).content, '')
  await assert.rejects(h.invoke('read', { ...args, cursor: '3' }))
  let cursor, full = ''
  do {
    h.nextStep()
    const page = await h.invoke('read', { ...args, cursor })
    assert(!('partId' in page))
    assert.equal(page.start, full.length)
    assert(page.content.isWellFormed())
    full += page.content
    cursor = page.nextCursor
  } while (cursor)
  assert.equal(full, history)
  assert.equal((await h.poll('a', 'r')).progress[0].partsRead, 0)
  await assert.rejects(h.invoke('reply', { itemId: 'r0', body: 'test', sources: ['r0#1'] }))
  await assert.rejects(h.invoke('checkpoint', { itemId: 'r0', partId: 'r0#1', findings: 'test' }))
  await h.revoke('a', 'r')
  assert.doesNotMatch(JSON.stringify(h.disk), /secret/)
  await assert.rejects(h.invoke('read', args))
  await assert.rejects(h.submit('a', request))
})

test('Temporary reviewer sees only the newly shared history, not the old grant or extra tools', async t => {
  const h = await isolatedHost(t)
  const a = h.live.get('a')
  a.session.header.agentPreset = a.ctx.preset = 'margin-review'
  await h.submit('b', review('old'))
  const request = submitOne(encode())
  await h.submit('a', request, { restricted: true })
  assert.deepEqual(h.ctx.tools.getAll(a).map(t => t.name).sort(),
    ['annotation_checkpoint', 'annotation_list', 'annotation_read', 'annotation_reply'])
  await assert.rejects(h.invoke('read', { itemId: 'old0' }))
  const args = { itemId: request.items[0].itemId, field: 'history' }
  assert.equal((await h.invoke('read', args)).content, encode())
  assert.deepEqual(h.disk.activity, {})
  a.ctx.preset = 'other'
  await assert.rejects(h.invoke('read', args))
})

test('Git RPC sends only the path and session and checks the receipt', async () => {
  const response = { op: 'git', sessionId: 'a' }
  const bridge = createBridge({ connection: { rpc: { async call(channel, endpoint, payload) {
    assert.deepEqual(payload, { op: 'git', sessionId: 'a', reviewId: undefined, path: 'guide.md' })
    return { ok: true, value: response }
  } } } })
  assert.equal(await bridge.git('a', 'guide.md'), null)
  response.comparison = { tracked: true }
  assert.deepEqual(await bridge.git('a', 'guide.md'), response.comparison)
  response.sessionId = 'b'
  await assert.rejects(bridge.git('a', 'guide.md'), { code: 'margin-notes/connection' })
})
