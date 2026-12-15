import test from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory } from 'fake-indexeddb'
import { envelope, promptFor, putDraft, storage, keyOf, receive } from '../src/client/records.js'
import { createController } from '../src/client/controller.js'

const source = { kind: 'file', key: '/secret/document.md', label: 'document.md' }
function draft(id, quote = '西门') {
  return { id, selection: { text: quote, location: '第 2 段', prefix: 'PRIVATE_PREFIX', suffix: 'PRIVATE_SUFFIX' },
    text: '修改 ' + id, staged: true }
}
function setup(t) {
  const db = storage(new IDBFactory())
  const logs = [], replies = [], listeners = []
  const transport = {
    async prepare(target) { logs.push(['prepare', target]); return target === 'current' ? 'a' : 'b' },
    targets: () => [], isReviewer: () => false, budget: () => 2048,
    async send(id, text, onRequest) { logs.push(['send', id, text]); onRequest('rpc'); return 'rpc' },
    watch(id, rpc, notify) { listeners.push(notify); return () => {} },
    dispose() {},
  }
  const bridge = {
    async submit(id, review, opts) { logs.push(['grant', id, review, opts]) },
    async poll() { return { replies, progress: [] } },
    async revoke(...args) { logs.push(['revoke', ...args]) },
  }
  const app = createController(transport, bridge, db)
  t.after(() => app.dispose())
  return { logs, app, transport, bridge, replies, db, listeners }
}
const input = (drafts, target = 'current') => ({ source, drafts, sessionId: 'a', summary: '', target })

test('same path in another profile or different material kind never shares a draft', async t => {
  const factory = new IDBFactory()
  const local = storage(factory,'first'), other = storage(factory,'second')
  t.after(()=>{local.close();other.close()})
  const key = keyOf(source)
  await local.access(key,row=>putDraft(row,draft('one')))
  assert.equal((await local.access(key)).drafts.length,1)
  assert.equal((await other.access(key)).drafts.length,0)
  assert.equal((await local.access(keyOf({...source,kind:'chat'}))).drafts.length,0)
})

test('long selections are references, not silently clipped prompts; private context never crosses the bridge', () => {
  const review = envelope(source, [draft('note', '文'.repeat(80000))])
  const prompt = promptFor(review, 1024)
  assert.ok(prompt.length <= 1024)
  assert.match(prompt, /annotation_read/)
  assert.doesNotMatch(prompt, /文文/)
  assert.equal(review.items[0].quote.length, 80000)
  assert.doesNotMatch(JSON.stringify(review), /PRIVATE|secret/)
  assert.throws(() => promptFor(review, 12), { labelKey: 'errBudget' })
  assert.throws(() => envelope(source, [draft('note', '字'.repeat(360000))]), /1 MiB/)
  assert.throws(() => envelope(source, Array.from({length:81},(_,i) => draft(i))), /80/)
})

test('two staged + one immediate, batch reroutes only the two and persists reverse-order replies', async t => {
  const { app, logs, db, replies } = setup(t)
  const items = [draft('one'),draft('two'),draft('three')]
  await app.change(source, row => items.forEach(d => putDraft(row, d)))
  assert.equal(logs.length, 0)
  await app.submit(input([items[2]]))
  assert.equal(logs[2][1], 'a')
  assert.doesNotMatch(logs[2][2], /修改 one|修改 two|PRIVATE/)
  const waiting = app.record(source).drafts
  assert.equal(waiting.length, 2)
  await app.submit(input(waiting, 'temporary'))
  assert.equal(logs.filter(l => l[0] === 'send').length, 2)
  const [, target, review, options] = logs[4]
  assert.equal(target, 'b'); assert.equal(options.restricted, true)
  const batch = app.record(source).batches[1]
  const [one,two] = review.items
  replies.push({ itemId: two.itemId, body:'第二条' }, { itemId:'unrelated', body:'不属于本轮' })
  await app.refresh(source, batch, {status:'completed',body:'不是逐条回复'})
  assert.equal(app.record(source).threads[1].entries[0].replies.length, 0)
  replies.push({ itemId: one.itemId, body:'第一条' })
  await app.refresh(source, batch)
  await app.refresh(source, batch)
  const stored = await db.access(keyOf(source))
  assert.equal(stored.batches[1].state, 'answered')
  assert.deepEqual(stored.threads.map(t=>t.entries[0].replies.map(r=>r.body)),[[],['第一条'],['第二条']])
  await app.revoke(source,batch)
  assert.equal(logs.at(-1)[0], 'revoke')
  assert.equal(app.record(source).batches[1].revoked, true)
})

test('known failures restore drafts, uncertain accept never duplicates send, thread follow-up is independent', async t => {
  const {app, logs, transport} = setup(t)
  const d = draft('a')
  await app.change(source, row => putDraft(row,d))
  const send = transport.send
  transport.send = async () => { throw Error('拒绝') }
  await assert.rejects(app.submit(input([d])), /拒绝/)
  assert.ok(!app.record(source).drafts[0].pending)
  assert.equal(logs.at(-1)[0],'revoke')
  transport.send = async (...args) => { await send(...args); throw Object.assign(Error(), {uncertain:true}) }
  await Promise.all([app.submit(input([d])), assert.rejects(app.submit(input([d])),{ labelKey: 'errBusy' })])
  assert.equal(app.record(source).drafts.length,0)
  assert.equal(logs.filter(r=>r[0]==='send').length,1)
  const b = app.record(source).batches[0]
  assert.equal(b.uncertain,true)
  await app.refresh(source,b,{status:'completed',body:'答复'})
  const follow = {...draft('b'),threadId:'a'}
  await app.change(source,row=>putDraft(row,follow))
  transport.send=send
  await app.submit(input([follow]))
  const row = app.record(source)
  assert.equal(row.threads.length,1); assert.equal(row.threads[0].entries.length,2)
  assert.notEqual(row.threads[0].entries[0].itemId,row.threads[0].entries[1].itemId)
  assert.equal(row.threads[0].entries[0].replies[0].body,'答复')
})

test('near-full session, concurrent edits, no grant before validation and no storage writes to repository', async t => {
  const {app,logs,transport,db} = setup(t)
  const d = draft('saved')
  await Promise.all(['other','saved'].map(id=>app.change(source,row=>putDraft(row,draft(id)))))
  transport.budget=()=>0
  await assert.rejects(app.submit(input([d])),{ labelKey: 'errBudget' })
  assert.equal(logs.length,1)
  const row = await db.access(keyOf(source))
  assert.equal(row.drafts.length,2)
  assert.equal(row.batches.length,0)
  assert.equal(receive(row,'unknown',{}),false)
  await assert.rejects(app.submit(input([{...d, text:'stale'}])),{ labelKey: 'errDraft' })
})
