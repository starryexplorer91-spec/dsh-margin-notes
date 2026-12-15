import test from 'node:test'
import assert from 'node:assert/strict'
import { installLabels } from '../src/client/labels.js'
import { bodyInView } from '../src/client/inbox.js'
import { blockSubmitRepeat, displayLocation, queueLabel, inboxGroups, nextUnread, openInboxThread, quotePreview, leaveAfterSave } from '../src/client/presentation.js'
import { createController } from '../src/client/controller.js'
import { IDBFactory } from 'fake-indexeddb'
import { storage } from '../src/client/records.js'

const labels = {}
installLabels({}, labels)
const { t } = labels
const file = { kind: 'file', key: '/x/指南.md', label: '指南.md' }
const chat = { kind: 'chat', key: 'chatA' }

test('holding Enter cannot advance preview and confirm with one key press', () => {
  const blocked = input => {
    const actions = []
    blockSubmitRepeat({ key: 'Enter', repeat: true, target: { tagName: 'TEXTAREA' }, nativeEvent: {},
      preventDefault: () => actions.push('default'), stopPropagation: () => actions.push('propagation'), ...input })
    return actions
  }
  for (const input of [{ ctrlKey: true }, { metaKey: true }, { target: { tagName: 'BUTTON' } }]) {
    assert.deepEqual(blocked(input), ['default', 'propagation'])
    assert.deepEqual(blocked({ ...input, repeat: false }), [])
  }
  assert.deepEqual(blocked({}), [])
  assert.deepEqual(blocked({ ctrlKey: true, key: 'a' }), [])
  assert.deepEqual(blocked({ metaKey: true, nativeEvent: { isComposing: true } }), [])
})

test('an empty toolbar is quiet; saved, staged and interrupted reviews are distinct', () => {
  assert.equal(queueLabel(t, []), '')
  assert.equal(queueLabel(t, [{}]), 'Drafts 1')
  assert.equal(queueLabel(t, [{ staged: true }, {}, { staged: true, pending: 'r' }]), 'In review 1 · Drafts 1 · Check delivery')
})

test('navigation wraps and disambiguates sources; read status remains independent of resolution', () => {
  const a = { id: 'x', source: file, unread: ['a'], resolved: true }
  const b = { id: 'x', source: chat, unread: ['b', 'c'], resolved: false }
  const c = { id: 'y', source: file, unread: [], resolved: false }
  const items = [a, c, b]
  assert.deepEqual(inboxGroups(items), { unread: [a, b], open: [c, b], closed: [a] })
  assert.equal(nextUnread(items, chat, 'x'), a)
  assert.equal(nextUnread(items, file, 'x'), b)
  assert.equal(nextUnread([a, c], file, 'x'), undefined)
  assert.equal(nextUnread([], chat, 'y'), undefined)
  assert.equal(nextUnread(items, chat, 'stale'), a)
  assert.deepEqual(a.unread, ['a'])
})

test('inbox navigation keeps the filter and scroll, ignores stale clicks and never grants cross-session actions', async context => {
  const app = createController({ dispose() {} }, {}, storage(new IDBFactory()))
  context.after(() => app.dispose())
  app.t = t
  const home = { sessionId: 'home', source: chat, filter: 'open', scrollTop: 238 }
  const item = { id: 'a', source: file }
  await app.change(file, row => {
    row.batches.push({ id: 'b', state: 'waiting', agent: '测试' })
    row.threads.push({ id: 'a', resolved: false, selection: { text: '西门' },
      entries: [{ batchId: 'b', itemId: 'i', text: '哪扇门？', replies: [] }] })
  })
  const detach = app.attach(() => ({ sessionId: 'elsewhere', source: file, jump: () => true, valid: () => true }))
  app.show(home)
  const stale = openInboxThread(app, home, home, item)
  app.show(null)
  await stale
  assert.equal(app.panel(), null)
  app.show(home)
  await openInboxThread(app, home, home, item)
  assert.equal(app.panel().home, home)
  assert.equal(app.panel().home.filter, 'open')
  assert.equal(app.panel().home.scrollTop, 238)
  assert.equal(app.panel().valid, undefined)
  assert.equal(app.panel().jump, undefined)
  detach()
  await assert.rejects(openInboxThread(app, app.panel(), home, { ...item, id: 'missing' }), { labelKey: 'unknown' })
})

test('short viewports, outer clipping and a partly exposed line cannot acknowledge hidden replies', () => {
  const area = (top, bottom) => ({ top, bottom })
  const inner = area(0, 1700), frame = area(8, 316)
  assert.equal(bodyInView(inner, area(486, 540), frame, area(0, 380)), false)
  assert.equal(bodyInView(inner, area(300, 400), frame, area(0, 380)), false)
  assert.equal(bodyInView(inner, area(120, 240), frame, area(228, 380)), false)
  assert.equal(bodyInView(inner, area(120, 240), frame, area(200, 380)), true)
  assert.equal(bodyInView(inner, area(10, 31), frame, area(0, 380)), true)
})

test('dismissing the editor and switching panels share a save; errors keep text available for retry', async () => {
  const panel = {}, events = []
  const write = Promise.withResolvers()
  const leave = save => leaveAfterSave(panel, save, () => events.push("closed"), () => events.push("failed"), b => events.push(b))
  const closing = leave(() => write.promise)
  assert.equal(leave(() => assert.fail('should not run twice')), closing)
  assert.deepEqual(events, [true])
  write.reject(Error('unavailable'))
  assert.equal(await closing, false)
  assert.deepEqual(events, [true, 'failed', false])
  assert.equal(await leave(() => Promise.resolve()), true)
  assert.deepEqual(events, [true, 'failed', false, true, 'closed', false])
  panel.locked = true
  assert.equal(leave(() => assert.fail('a submit is in progress')), false)
  panel.locked = false
  assert.equal(leave(() => null), true)
})

test('previews fold multiline and long excerpts without altering short verbatim selections', () => {
  assert.deepEqual(quotePreview('a  b\n  c '), { text: 'a  b\n  c ', clipped: false })
  assert.deepEqual(quotePreview('a\nb\nc'), { text: 'a b c', clipped: true })
  assert.equal(quotePreview('一'.repeat(120)).clipped, false)
  assert.equal(quotePreview('一'.repeat(1024 * 256)).text.length, 120)
  assert.ok(quotePreview('一'.repeat(118) + '🙂就到这里').text.isWellFormed())
})

test('English and Chinese share the same label and placeholder set; locations leave source data intact', () => {
  let tables
  const locale = { register(ns, dicts) { tables = dicts }, bind() { return key => tables.en[key] } }
  const app = {}
  installLabels({ locale, effect: init => init() }, app)
  assert.deepEqual(Object.keys(tables.en).sort(), Object.keys(tables.zh).sort())
  const args = value => (value.match(/\{\w+\}/g) || []).sort()
  for (const [key, text] of Object.entries(tables.zh)) {
    assert.deepEqual(args(text), args(tables.en[key]), key)
  }
  const selection = { view: 'markdown', location: '渲染稿 1:4' }
  assert.equal(displayLocation(app.t, selection), 'Preview 1:4')
  assert.equal(selection.location, '渲染稿 1:4')
  assert.equal(displayLocation(t, { messages: [{ role: 'user', seq: 4 }] }), 'User · #4')
})
