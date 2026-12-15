import test from 'node:test'
import assert from 'node:assert/strict'
import { IDBFactory } from 'fake-indexeddb'
import { createController } from '../src/client/controller.js'
import { historyPlan, permitHistory, setHistoryChoice } from '../src/client/context.js'
import { blank, storage } from '../src/client/records.js'

const source = { kind: 'file', key: '/private/south.md', label: 'south.md' }
const pick = { text: '西门', prefix: 'NEVER-PREFIX', suffix: 'NEVER-SUFFIX', location: 'L1:3' }
const follow = { id: 'f', threadId: 'old', selection: pick, text: '去做吧', staged: true }
const other = { ...follow, id: 'more', threadId: undefined, text: '另一处' }
const entry = (batchId, text, body) => ({ batchId, itemId: batchId, text,
  replies: [{ replyId: batchId, itemId: batchId, body }] })
const batch = (id, sessionId = 'a') => ({ id, sessionId, summary: 'NEVER-BRIEF', createdAt: Date.now(), state: 'answered' })
function seed() {
  const thread = { id: 'old', selection: pick, resolved: false, entries: [
    entry('r1', '怎么改？', '建议把入口改为南门'), entry('gone', 'NEVER-REVOKED', 'NEVER-GONE'),
    entry('expired', 'NEVER-OLD', 'NEVER-OLD'), entry('empty', 'NEVER-WAITING', '')] }
  thread.entries.at(-1).replies = []
  return { ...blank(), drafts: [follow, other, { ...other, id: 'draft', text: 'NEVER-DRAFT' }],
    threads: [thread, { ...thread, id: 'separate', entries: [entry('r1','NEVER-SIBLING','NEVER-ANSWER')] }],
    batches: [batch('r1'), { ...batch('gone'), revoked: true }, { ...batch('expired'), createdAt: 0 }, batch('empty')] }
}
function plan(row, target = 'b', drafts = [follow, other]) { return historyPlan(row, source, drafts, target, 'a') }

test('follow-up is bound to the exact discussion, not other items from its batch or their instructions', () => {
  const row = seed(), cross = plan(row), same = plan(row,'current')
  assert.equal(cross.different, true); assert.equal(same.different, false)
  assert.ok(permitHistory(same)); assert.throws(() => permitHistory(cross), { labelKey: 'errConfirm' })
  assert.throws(() => permitHistory(plan(row,'temporary')), { labelKey: 'errConfirm' })
  assert.equal(cross.count, 1); assert.equal(cross.omitted, 3)
  assert.equal(cross.pieces.length, 1); assert.equal(cross.pieces[0].id,'f')
  assert.deepEqual(JSON.parse(cross.pieces[0].history), [{ question: '怎么改？', replies: ['建议把入口改为南门'] }])
  assert.equal(plan(row, 'b', [other]).count, 0)
  assert.equal(plan(row, 'b', [{...follow, selection: {text:'不相干'}}]).count, 0)
  row.threads[0].resolved = true; assert.equal(plan(row).count, 0)
})

test('history bounds keep the newest complete exchanges in chronological order and report omissions', () => {
  const row = seed()
  row.threads[0].entries = Array.from({length: 36}, (_,i) => entry('r1', `Q${i}`, 'answer'))
  const many = plan(row)
  assert.equal(many.count,32); assert.equal(many.omitted,4)
  assert.equal(JSON.parse(many.pieces[0].history)[0].question,'Q4')
  row.threads[0].entries = [entry('r1', 'long', '问'.repeat(6000))]
  const last = row.threads[0].entries.at(-1)
  last.replies = Array(8).fill(last.replies[0])
  assert.equal(plan(row).count,0)
  row.threads[0].entries.push(entry('r1', 'new', 'answer'))
  assert.equal(plan(row).count,1); assert.equal(plan(row).omitted,1)
})

async function setup(t) {
  const db = storage(new IDBFactory()), calls = []
  const transport = {
    async prepare(target) { return target === 'current' ? 'a' : target },
    targets: () => [{id:'b',label:'乙'}], budget: () => 8192, isReviewer: () => false,
    async send(id, text) { calls.push(['send', id, text]); return 'sent' },
    watch: () => () => {}, dispose() {},
  }
  const bridge = { async submit(id, review) { calls.push(['share',id,review]) },
    async revoke(id) { calls.push(['revoke',id]) } }
  const app = createController(transport, bridge, db)
  t.after(() => app.dispose())
  const row = await app.change(source, row => Object.assign(row,seed()))
  const input = {source, sessionId:'a', target:'b', drafts:[follow, other], summary:'', grouped:true,
    permit: permitHistory(plan(row),true) }
  return { app, row, transport, bridge, calls, input }
}

test('cross-session confirmation sends only the displayed exchange; storage never replicates it', async t => {
  const {app,calls,input} = await setup(t)
  await app.submit(input)
  assert.deepEqual(calls.map(c => c[0]),['share','send'])
  assert.equal(calls[0][1],'b'); assert.equal(calls[1][1],'b')
  const {items} = calls[0][2]
  assert.equal(items[0].text,'去做吧'); assert.equal(items[1].history,undefined)
  assert.equal(items[0].history,plan(seed()).pieces[0].history)
  assert.match(calls[1][2], /改为南门/); assert.doesNotMatch(JSON.stringify(calls),/NEVER|private/)
  const added = app.record(source).threads[0].entries.at(-1)
  assert.equal(added.history,undefined); assert.equal(added.historyCount,1)
})

test('opting out leaves the new request and excerpt intact, with no historical reply', async t => {
  const {app,calls,input} = await setup(t)
  await app.submit({...input,permit:undefined})
  assert.doesNotMatch(JSON.stringify(calls),/NEVER|南门|history/)
  assert.match(calls[1][2],/西门/)
})

test('stale preview, changed recipient and a newly delivered reply cannot silently extend consent', async t => {
  const {app,calls,transport,input} = await setup(t)
  await assert.rejects(app.submit({...input,target:'current'}), { labelKey: 'errChanged' })
  transport.prepare = async () => 'someone-else'
  await assert.rejects(app.submit(input), { labelKey: 'errRecipient' })
  transport.prepare = async () => { await app.change(source, row => { row.threads[0].entries[0].replies.push({body:'unexpected'}) }); return 'b' }
  await assert.rejects(app.submit(input), { labelKey: 'errChanged' })
  assert.deepEqual(calls,[])
  assert.ok(app.record(source).drafts.every(d => !d.pending))
})

test('batch opt-out survives an edit, prevents stale sends, and does not touch other drafts', async t => {
  const { app, input, calls } = await setup(t)
  await app.change(source, row => setHistoryChoice(row, input.drafts, true))
  assert.equal(app.record(source).drafts[0].omitHistory,true)
  assert.ok(app.record(source).drafts.slice(1).every(d => !d.omitHistory))
  await app.change(source, row => { row.drafts[0] = {...row.drafts[0]} })
  await assert.rejects(app.submit(input), { labelKey: 'errChanged' })
  assert.equal(calls.length,0)
  await app.change(source, row => setHistoryChoice(row, input.drafts, false))
  await app.submit(input)
  assert.match(calls[1][2], /改为南门/)
})

test('another controller cannot recover a pending review during delivery', { skip: !globalThis.navigator?.locks }, async t => {
  const { app, input, calls, bridge, transport } = await setup(t)
  const second = createController(transport, bridge, storage(new IDBFactory()))
  t.after(() => second.dispose())
  const write = bridge.submit
  bridge.submit = async (...args) => {
    const batch = app.record(source).batches.at(-1)
    assert.equal(batch.state,'submitting')
    await assert.rejects(second.revoke(source,batch), { labelKey: 'errBusy' })
    await write(...args)
  }
  await app.submit(input)
  assert.deepEqual(calls.map(c => c[0]), ['share','send'])
})

test('loss of the current reservation while authorizing invalidates even a matching preview', async t => {
  const { app, input, calls, bridge } = await setup(t)
  bridge.submit = async () => { await app.change(source,row => { row.batches.pop() }) }
  await assert.rejects(app.submit(input), { labelKey: 'errCancelled' })
  assert.deepEqual(calls, [['revoke','b']])
  assert.ok(app.record(source).drafts.every(d => !d.pending))
})

test('a revocation while granting cancels delivery and releases the new grant', async t => {
  const {app,calls,bridge,input} = await setup(t)
  bridge.submit = async () => { await app.change(source, row => { row.batches[0].revoked = true }) }
  await assert.rejects(app.submit(input), { labelKey: 'errChanged' })
  assert.deepEqual(calls,[['revoke','b']]); assert.ok(app.record(source).drafts.every(d => !d.pending))
})
