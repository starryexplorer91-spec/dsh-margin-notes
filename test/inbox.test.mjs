import test from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory } from 'fake-indexeddb'
import { createController } from '../src/client/controller.js'
import { bodyInView, sourceFor, summarize } from '../src/client/inbox.js'
import { storage, keyOf, receive, blank, acknowledge, marksFor, unreadKeys } from '../src/client/records.js'
import { isolatedHost, createBridge, review } from './in-memory.mjs'

const file = { kind: 'file', key: '/private/入口.md', label: '入口.md' }
const chat = { kind: 'chat', key: 'origin', label: '聊天记录' }
const batch = { id: 'review1', sessionId: 'a', agent: '审稿人', state: 'waiting', createdAt: Date.now(), draftIds: ['d'] }
const reply = (id, body = id) => ({ itemId: 'review10', replyId: id, body, createdAt: Date.now() })
const result = (...replies) => ({ replies, progress: [] })
function seed(row, responses = [], resolved = false) {
  row.batches.push({ ...batch })
  row.threads.push({ id: 'd', selection: { text: '入口', suffix: 'SECRET CONTEXT' }, resolved,
    entries: [{ batchId: batch.id, itemId: 'review10', text: '哪扇门', replies: responses }] })
  row.drafts.push({ id: 'secret', text: 'PRIVATE DRAFT' })
}
function controller(t, bridge, db) {
  const app = createController({ dispose() {}, watch() { assert.fail('inbox resumed a session') } }, bridge, db)
  t.after(() => app.dispose())
  return app
}

test('inbox restores legacy v1 rows across closed files and chats without reading drafts into the index', async t => {
  const factory = new IDBFactory()
  const db = storage(factory, 'origin-1')
  await db.access(keyOf(file), row => seed(row, [reply('old')]))
  await db.access(keyOf(chat), row => seed(row, [reply('done')], true))
  const app = controller(t, {}, db)
  await app.start()
  assert.equal(app.inbox().items.length, 2)
  assert.equal(app.inbox().unread, 1)
  assert.equal(app.record(file).threads.length, 0)
  assert.equal(sourceFor(keyOf(chat)).sessionId, 'origin')
  assert.equal(sourceFor(keyOf(file)).label, '入口.md')
  assert.doesNotMatch(JSON.stringify(app.inbox()), /SECRET|PRIVATE/)
  await app.acknowledge(chat, 'd', [], false)
  assert.equal(app.inbox().unread, 1)
  const item = app.inbox().items.find(i => i.source.kind === 'file')
  await app.acknowledge(file, item.id, item.unread)
  assert.equal(app.inbox().unread, 0)
  assert.equal((await db.access(keyOf(file))).threads[0].resolved, false)
  const again = controller(t, {}, storage(factory, 'origin-1'))
  await again.start()
  assert.equal(again.inbox().unread, 0)
  const other = controller(t, {}, storage(factory, 'origin-2'))
  await other.start()
  assert.equal(other.inbox().items.length, 0)
})

test('receipts survive out-of-order polls and resolving acknowledges only the displayed ids', () => {
  const row = blank()
  seed(row)
  const first = reply('first'), second = reply('second')
  receive(row, batch.id, result(first))
  const seen = unreadKeys(row.threads[0])
  receive(row, batch.id, result(first, second))
  assert.equal(marksFor(row)[0].unread, 2)
  acknowledge(row, 'd', seen, true)
  assert.equal(receive(row, batch.id, result(first)), false)
  assert.equal(receive(row, batch.id, result(first, second, first)), false)
  assert.equal(row.threads[0].resolved, true)
  assert.equal(marksFor(row)[0].unread, 1)
  assert.equal(summarize(file, row).items[0].reply, 'second')
  assert.equal(acknowledge(row, 'd', seen, true), false)
  acknowledge(row, 'd', [], false)
  assert.equal(row.threads[0].resolved, false)
  assert.equal(marksFor(row)[0].unread, 1)
})

test('fallback followed by identical tool reply stays read, new text is fresh', () => {
  const row = blank()
  seed(row)
  receive(row, batch.id, result(), { status: 'completed', body: '西门' })
  acknowledge(row, 'd', unreadKeys(row.threads[0]))
  receive(row, batch.id, result(reply('id', '西门')))
  assert.equal(marksFor(row)[0].unread, 0)
  receive(row, batch.id, result(reply('id', '西门'), reply('extra', '更正：南门')))
  assert.equal(marksFor(row)[0].unread, 1)
  assert.equal(row.threads[0].entries[0].replies.length, 2)
})

test('owner inbox reconciles closed and already answered batches without resuming the model', async t => {
  const h = await isolatedHost(t)
  await h.submit('a', review(batch.id))
  const db = storage(new IDBFactory())
  await db.access(keyOf(file), row => seed(row))
  const app = controller(t, h, db)
  await app.start()
  assert.equal(app.inbox().unread, 0)
  await h.invoke('reply', { itemId: 'review10', body: '南门' })
  await app.check()
  assert.equal(app.inbox().unread, 1)
  assert.equal(app.record(file).threads.length, 0)
  const entry = app.inbox().items[0]
  await app.acknowledge(file, entry.id, entry.unread, true)
  assert.equal(app.inbox().unread, 0)
  await h.invoke('reply', { itemId: 'review10', body: '补充：九点开门' })
  await app.check()
  await app.check()
  assert.equal(app.inbox().unread, 1)
  assert.equal(app.inbox().items[0].resolved, true)
  assert.equal(app.inbox().items[0].reply, '补充：九点开门')
  assert.deepEqual(await h.updates([{ ...batch, count: 0, sessionId: 'b' }]), [])
  await assert.rejects(h.updates(Array(129).fill({ ...batch, count: 0 })))
  await h.revoke('a', batch.id)
  assert.deepEqual(await h.updates([{ ...batch, count: 0 }]), [])
})

test('bulk checks send only receipt pairs and counts, reject forged ids and retry after failures', async t => {
  let sent
  const bridge = createBridge({ connection: { rpc: { async call(route, name, payload) {
    sent = payload
    return { ok: true, value: { op: 'updates', changed: ['unknown'] } }
  } } } })
  await assert.rejects(bridge.updates([{ ...batch, count: 0, source: file }]))
  assert.deepEqual(sent.checks, [{ sessionId: 'a', reviewId: 'review1', count: 0 }])
  assert.doesNotMatch(JSON.stringify(sent), /private|审稿人|入口/)
  const db = storage(new IDBFactory())
  await db.access(keyOf(file), row => seed(row))
  const app = controller(t, bridge, db)
  await app.start()
  assert.equal(app.inbox().offline, true)
  bridge.updates = async () => []
  await app.check()
  assert.equal(app.inbox().offline, false)
})

test('two live windows discover previously unopened sources, propagate read, resolve and reopen', async t => {
  const factory = new IDBFactory(), scope = crypto.randomUUID()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'indexedDB')
  Object.defineProperty(globalThis, 'indexedDB', { configurable: true, value: factory })
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'indexedDB', original)
    else delete globalThis.indexedDB
  })
  const first = controller(t, { profile: async () => scope })
  const second = controller(t, { profile: async () => scope })
  await Promise.all([first.start(), second.start()])
  function until(app, matches) {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => { off(); reject(Error('missing broadcast')) }, 2500)
      const off = app.subscribe(() => {
        if (matches(app.inbox())) { clearTimeout(timer); off(); resolve() }
      })
    })
  }
  const incoming = until(second, s => s.unread === 1)
  await first.change(file, row => seed(row, [reply('abc')]))
  await incoming
  const seen = until(first, s => !s.unread && s.items[0].resolved)
  await second.acknowledge(file, 'd', second.inbox().items[0].unread, true)
  await seen
  const reopen = until(second, s => !s.unread && !s.items[0].resolved)
  await first.acknowledge(file, 'd', [], false)
  await reopen
})

test('author only, blank scrollport and partial first line do not expose a reply', () => {
  const port = { top: 80, bottom: 400 }
  assert.equal(bodyInView(port, { top: 405, bottom: 450 }), false)
  assert.equal(bodyInView(port, { top: 388, bottom: 540 }), false)
  assert.equal(bodyInView(port, { top: 377, bottom: 540 }), true)
  assert.equal(bodyInView(port, { top: 0, bottom: 0 }), false)
  assert.equal(bodyInView(port, { top: 50, bottom: 112 }), true)
})

test('pending follow-up is not hidden behind a read answer, and cannot bypass a resolution', async t => {
  const db = storage(new IDBFactory())
  const pending = { id: 'f', threadId: 'd', text: '再确认？', selection: { text: '入口' } }
  await db.access(keyOf(file), row => {
    seed(row, [reply('first')], true)
    row.drafts.push(pending)
  })
  const app = controller(t, {}, db)
  await assert.rejects(app.submit({ source: file, sessionId: 'a', drafts: [pending] }), { labelKey: 'errResolved' })
  const row = await db.access(keyOf(file))
  assert.equal(row.drafts.at(-1).pending, undefined)
  acknowledge(row, 'd', [], false)
  row.drafts.at(-1).pending = 'round-2'
  assert.throws(() => acknowledge(row, 'd', [], true), { labelKey: 'errPending' })
  row.batches.push({ ...batch, id: 'round-2', createdAt: Date.now() + 1000 })
  row.threads[0].entries.push({ itemId: 'next', text: pending.text, batchId: 'round-2', replies: [] })
  const item = summarize(file, row).items[0]
  assert.equal(item.waiting, true)
  assert.equal(item.text, pending.text)
  assert.equal(item.reply, undefined)
  assert.equal(item.time, row.batches.at(-1).createdAt)
})
