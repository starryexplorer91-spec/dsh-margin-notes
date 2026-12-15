import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fixture, agent, review, media, nativeServices, signal, createBridge } from './in-memory.mjs'

test('Only the exact live recipient receives the grant; IDs and claimed identities give no access', async t => {
  const h = await fixture(t)
  const a = h.live.get('a'), b = h.live.get('b')
  const enabled = who => h.ctx.tools.getAll(who).length === 4
  assert.equal(h.ctx.tools.getAll().length, 4)
  assert.equal(enabled(a), false)
  const request = review()
  request.items[0].thread = 'PRIVATE DRAFT'
  await h.submit('a', request)
  assert(!JSON.stringify(h.disk).includes('PRIVATE DRAFT'))
  assert(enabled(a))
  assert(!enabled(b))
  assert(!enabled({ ...a }))
  for (const caller of [null, b, { ...a }]) {
    await assert.rejects(h.invoke('read', { itemId: 'r0' }, caller))
    await assert.rejects(h.invoke('list', { reviewId: 'r' }, caller))
    await assert.rejects(h.invoke('reply', { itemId: 'r0', body: 'wrong' }, caller))
  }
  await assert.rejects(h.invoke('read', { itemId: 'r0', sessionId: 'a' }))
  await assert.rejects(h.poll('b', 'r'))
  await h.revoke('a', 'reservation-only')
  await assert.rejects(h.revoke('b', 'r'))
  await assert.rejects(h.submit('b', request))
  await assert.rejects(h.submit('a', review('r', 'different')))
  await h.submit('a', request)
  h.ctx.workspaceRegistry.archivedSessionIds.push('a')
  assert(!enabled(a))
  await assert.rejects(h.invoke('read', { itemId: 'r0' }))
  h.ctx.workspaceRegistry.archivedSessionIds.pop()
  h.live.set('a', agent('a'))
  h.live.get('a').session.header.createdAt++
  await assert.rejects(h.invoke('read', { itemId: 'r0' }))
})

test('Paging, literal cross-page hits, checkpoint provenance and duplicate out-of-order replies survive reloading', async t => {
  const h = await fixture(t)
  const quote = 'x'.repeat(1023) + '🍎**y**' + 'z'.repeat(1200)
  await h.submit('a', review('r', quote, 5))
  const list = await h.invoke('list', { reviewId: 'r' })
  assert.equal(list.items.length, 4)
  assert.equal((await h.invoke('list', { reviewId: 'r', cursor: list.nextCursor })).items[0].itemId, 'r4')
  const item = { itemId: 'r2' }
  await assert.rejects(h.invoke('checkpoint', { ...item, findings: '未读', partId: 'r2#1' }))
  const hit = await h.invoke('read', { ...item, query: 'x🍎**' })
  assert(hit.content.endsWith('x🍎**'))
  assert.equal((await h.invoke('read', { ...item, query: '.*' })).found, false)
  const part = { ...item, partId: hit.partId, findings: '重点' }
  await Promise.all([h.invoke('checkpoint', part), h.invoke('checkpoint', part)])
  let cursor, full = ''
  do {
    const page = await h.invoke('read', { ...item, cursor })
    full += page.content
    cursor = page.nextCursor
  } while (cursor)
  assert.equal(full, quote)
  assert.equal((await h.invoke('read', { ...item, field: 'text' })).content, '怎么修改？')
  await assert.rejects(h.invoke('reply', { itemId: 'r0', body: '错项', sources: [hit.partId] }))
  const reply = { ...item, body: '答三', sources: [hit.partId] }
  const two = await Promise.all([h.invoke('reply', reply), h.invoke('reply', reply)])
  assert.equal(two[0].replyId, two[1].replyId)
  await h.invoke('reply', { itemId: 'r0', body: '答一' })
  await h.close()
  const resumed = await fixture(t, h.disk)
  const { replies, progress } = await resumed.poll('a', 'r')
  assert.deepEqual(replies.map(r => r.itemId), ['r2', 'r0'])
  assert.equal(progress[1].replied, false)
  assert.deepEqual(progress[2], { ...item, partsRead: 3, totalParts: 3, checkpoints: 1, firstPendingCursor: '1', replied: true })
  assert.equal((await resumed.invoke('read', item)).findings, '重点')
  await resumed.revoke('a', 'r')
  await resumed.revoke('a', 'r')
  assert(!JSON.stringify(h.disk).includes('答一'))
  assert(!JSON.stringify(h.disk).includes('🍎'))
  await assert.rejects(resumed.invoke('read', item))
  await assert.rejects(resumed.submit('a', review('r', quote, 5)))
  await assert.rejects(resumed.poll('a', 'r'))
})

test('Cold and restricted targets have independent checks, including preset drift and shadowed tools', async t => {
  const h = await fixture(t)
  await assert.rejects(h.submit('missing', review()))
  await assert.rejects(h.submit('cold', review(), { restricted: true }))
  await h.submit('cold', review('cold'))
  h.live.set('cold', agent('cold'))
  assert.equal((await h.invoke('read', { itemId: 'cold0' }, h.live.get('cold'))).content, '选中的引文')
  await assert.rejects(h.submit('a', review(), { restricted: true }))
  const a = h.live.get('a')
  a.session.header.agentPreset = 'margin-review'
  await assert.rejects(h.submit('a', review()))
  a.ctx.preset = 'margin-review'
  await h.submit('a', review(), { restricted: true })
  const exposed = h.ctx.tools.getAll(a)
  h.ctx.tools.getAll = () => [...exposed, { name: 'extra' }]
  await assert.rejects(h.invoke('read', { itemId: 'r0' }))
  await assert.rejects(h.submit('a', review('untrusted')))
  h.ctx.tools.getAll = () => exposed.map(d => ({ ...d }))
  await assert.rejects(h.submit('a', review('shadow')))
})

test('Validation, pressure, cancellation, expiration and storage faults fail closed without leaking internals', async t => {
  const h = await fixture(t)
  await assert.rejects(h.submit('../target', review()))
  await assert.rejects(h.submit('a', review('r', '文'.repeat(350000))), /1 MiB/)
  await assert.rejects(h.submit('a', review('r', 'x'.repeat(900000), 2)), /1.5 MiB/)
  await assert.rejects(h.submit('a', review('r', 'x', 81)))
  const batch = review('r', 'x', 80)
  batch.items[0].text = '文'.repeat(6000)
  batch.items[0].quote = 'x'.repeat(1024 * 1024)
  h.ctx.fault = true
  await assert.rejects(h.submit('a', batch), error => !error.message.includes('private-path'))
  h.ctx.fault = false
  await h.submit('a', batch)
  h.ctx.tokenMeter = { contextPressure: () => ({ contextWindow: 128000, pressureTokens: 126500 }),
    measure: () => ({ totalTokens: 127000 }) }
  await assert.rejects(h.invoke('read', { itemId: 'r0' }), /余量/)
  assert.equal((await h.poll('a', 'r')).progress[0].partsRead, 0)
  await assert.rejects(h.invoke('reply', { itemId: 'r0', body: 'cancelled' }, h.live.get('a'), AbortSignal.abort()))
  await h.close()
  Object.values(h.disk.grants)[0].createdAt = 1
  const resumed = await fixture(t, h.disk)
  await assert.rejects(resumed.invoke('read', { itemId: 'r0' }))
  assert.equal(Object.values(h.disk.grants)[0].review, undefined)
})

test('Bridge rejects missing or mismatched acknowledgments and malformed envelopes', async t => {
  const h = await fixture(t)
  const route = h.routes.get('/api/margin-notes')
  const res = await route.fetch(new Request('https://example.invalid', { method: 'POST', body: 'bad' }))
  assert.equal(res.status, 415)
  await assert.rejects(createBridge({}).submit('a', review()))
  h.client.connection.rpc.call = async () => ({ ok: true, value: { op: 'submit', sessionId: 'b', reviewId: 'r' } })
  await assert.rejects(h.submit('a', review()))
})

// Optional, explicitly selected local SDK. No server, profile, session, or
// filesystem backend is opened. Native DSH modules use an in-memory carrier.
if (process.env.DSH_NOTE_MODULES) test('DSH integration: owner-only Connection, scoped tool set and durable DomainFacility contract', async t => {
  const { native, guest, ToolStep, assertObjectJsonSchema, validateJsonSchemaValue } = await nativeServices()
  const h = await fixture(t, media(), native)
  const a = h.live.get('a'), b = h.live.get('b')
  const capture = agent => ToolStep.capture(h.ctx.tools, agent)
  const before = capture(a)
  assert.deepEqual(before.declarations, [])
  await h.submit('a', review())
  const step = capture(a)
  assert.equal(step.declarations.length, 4)
  assert.deepEqual(capture(b).declarations, [])
  const tool = h.ctx.tools.get('annotation_read', a)
  assert(!h.ctx.tools.get('annotation_read', b))
  assert(!before.declares(tool) && step.declares(tool))
  assert(h.ctx.marginNotesHost.owns(tool))
  for (const schema of step.declarations) assertObjectJsonSchema(schema.parameters)
  const args = { itemId: 'r0' }
  const exec = { agent: a, signal, definition: tool }
  await assert.rejects(tool.execute(args, { ...exec, definition: { ...tool } }))
  await assert.rejects(tool.execute(args, { ...exec, agent: b }))
  const value = await tool.execute(args, exec)
  assert.equal(value.content, '选中的引文')
  assert.deepEqual(validateJsonSchemaValue(tool.output.schema, value, ''), [])
  assert.equal(JSON.parse(tool.output.render(args, value)[0].text).content, value.content)
  const profile = await h.profile()
  assert.match(profile,/^[0-9a-f-]{36}$/)
  guest()
  await assert.rejects(h.profile())
  await assert.rejects(h.poll('a', 'r'))
  await assert.rejects(h.revoke('a', 'r'))
  await assert.rejects(h.submit('b', review('other')))
  await h.close()
  const resumed = await fixture(t, h.disk, native)
  assert.equal(await resumed.profile(), profile)
  assert.equal((await resumed.poll('a', 'r')).progress[0].partsRead, 1)
  const current = resumed.live.get('a')
  const held = resumed.ctx.tools.get('annotation_read', current)
  assert.ok(held)
  await resumed.revoke('a', 'r')
  assert.deepEqual(resumed.ctx.tools.getAll(current), [])
  await assert.rejects(held.execute(args, { agent: current, signal, definition: held }))
  await assert.rejects(resumed.invoke('read', args))
})
