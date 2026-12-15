import test from 'node:test'
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { IDBFactory } from 'fake-indexeddb'
import { createController } from '../src/client/controller.js'
import { storage, unreadKeys } from '../src/client/records.js'
import { createDocumentNavigation, fileAddress } from '../src/client/navigation.js'
import { inboxReturnIndex, openInboxThread } from '../src/client/presentation.js'

const file = path => ({ kind: 'file', path, key: path, label: path.split('/').pop() })
const source = file('/文稿/试读 #1?%.md')
const item = { id: 'passage', quote: 'truncated…', source }
const home = { mode: 'inbox', source: { kind: 'chat', key: 'S' }, sessionId: 'S', filter: 'open', scrollTop: 216 }
const ok = () => ({ ok: true, value: { absolutePath: source.path } })

test('resource URIs preserve the absolute root and encode independent path components', async () => {
  assert.equal(fileAddress('A/B', file('/notes #/100%?.txt')), 'dsh-resource://file/session/A%2FB//notes%20%23/100%25%3F.txt')
  assert.equal(fileAddress('S', file('C:\\notes\\x.md')), 'dsh-resource://file/session/S/C:/notes/x.md')
  for (const path of ['relative.md', '../note.md', '/x/../y', 'file:///tmp/x', '/x/', '/x\0y']) {
    assert.equal(fileAddress('S', file(path)), undefined)
  }
  assert.equal(fileAddress('S', { ...source, key: '/other' }), undefined)
  assert.equal(fileAddress('S', { ...source, kind: 'chat' }), undefined)
  if (process.env.DSH_NOTE_MODULES) {
    const sdk = await import(pathToFileURL(process.env.DSH_NOTE_MODULES + '/dsh-util-workspace-path/lib/index.js'))
    for (const path of [source.path, 'D:\\A B\\提出.md', '//files/share/notes.md', '/a/100%?#:b.md']) {
      const address = fileAddress('author:a', file(path))
      assert.equal(address, sdk.sessionFileAddress('author:a', path))
      assert.equal(sdk.parseFileAddress(address).path, path.replaceAll('\\', '/'))
    }
  }
})

async function setup(t, stat = ok) {
  let session = 'S', active, mountedListener
  const calls = []
  const sidebarRight = {
    mounted: { getSnapshot: () => session, subscribe(fn) { mountedListener = fn; return () => { mountedListener = null } } },
    openResource(contentId, options) {
      calls.push({ contentId, options })
      active = { id: 'T', contentId, visible: true, signal: new AbortController().signal, navigation: { revision: calls.length } }
    },
    commandTarget: () => ({ tabId: active.id, navigationRevision: active.navigation.revision }),
    isTargetCurrent: target => target.tabId === active?.id && target.navigationRevision === active.navigation.revision,
    active: () => active,
  }
  const app = createController({ dispose() {} }, {}, storage(new IDBFactory()))
  app.t = key => key
  const nav = createDocumentNavigation({ sidebarRight, remote: { workspaceFiles: { stat } } }, app)
  t.after(() => { nav.dispose(); app.dispose(); assert.equal(mountedListener, null) })
  await app.change(source, row => {
    row.batches.push({ id: 'round', sessionId: 'reviewer', state: 'completed' })
    row.threads.push({ id: item.id, selection: { text: 'a complete passage' }, resolved: false,
      entries: [{ batchId: 'round', itemId: 'note', text: 'review', replies: [{ replyId: 'r', body: 'answer' }] }] })
  })
  app.show(home)
  return { app, nav, sidebarRight, calls, mount(id) { session = id; mountedListener?.() } }
}

test('filename opens a native text preview without seeking or clearing unread; restore is scoped and one-shot', async t => {
  const { app, nav, sidebarRight, calls } = await setup(t, (session, path) => {
    assert.equal(session, 'S'); assert.equal(path, source.path); return ok()
  })
  await nav.open(home, home, item, false)
  assert.deepEqual(calls, [{ contentId: fileAddress('S', source), options: { kind: 'text' } }])
  assert.equal(app.panel(), null)
  assert.equal(nav.receive('S', source, sidebarRight.active()), undefined)
  assert.equal(nav.takePosition('reviewer'), undefined)
  assert.deepEqual(nav.takePosition('S'), { filter: 'open', scrollTop: 216 })
  assert.equal(nav.takePosition('S'), undefined)
  assert.equal(unreadKeys(app.record(source).threads[0]).length, 1)
})

test('only the matching visible reader consumes a pending quote, even with duplicate names and thread ids', async t => {
  const { nav, app, sidebarRight } = await setup(t)
  await nav.open(home, home, item, true)
  const tab = sidebarRight.active()
  assert.equal(nav.receive('other', source, tab), undefined)
  assert.equal(nav.receive('S', file('/other/' + source.label), tab), undefined)
  assert.equal(nav.receive('S', source, { ...tab, id: 'old' }), undefined)
  assert.equal(nav.receive('S', source, { ...tab, visible: false }), undefined)
  assert.equal(nav.receive('S', source, { ...tab, signal: AbortSignal.abort() }), undefined)
  const jump = nav.receive('S', source, tab)
  assert.equal(jump.id, item.id)
  assert.equal(app.record(source).threads[0].selection.text, 'a complete passage')
  assert.equal(nav.receive('S', source, tab), undefined)
  assert.equal(unreadKeys(app.record(source).threads[0]).length, 1)
  jump.missing()
  assert.equal(app.notice(), 'quoteChanged')
})

test('reply opens only a discussion; its filename and quotation work without an attached preview', async t => {
  const { nav, app, sidebarRight, calls } = await setup(t)
  await openInboxThread(app, home, home, item)
  const thread = app.panel()
  assert.equal(thread.mode, 'thread')
  assert.equal(thread.valid, undefined)
  assert.equal(calls.length, 0)
  await nav.open(thread, thread.home, item, true)
  assert.equal(nav.receive('S', source, sidebarRight.active()).id, item.id)
  assert.deepEqual(nav.takePosition('S'), { filter: 'open', scrollTop: 216 })
})

test('an already visible relative address is reused only in the owning session', async t => {
  const { nav, app, calls } = await setup(t)
  let address = 'dsh-resource://file/session/S/relative.md'
  app.attach(() => ({ source, sessionId: 'S', address }))
  await nav.open(home, home, item, false)
  assert.equal(calls[0].contentId, address)
  address = 'dsh-resource://file/session/other/relative.md'
  app.show(home)
  await nav.open(home, home, item, false)
  assert.equal(calls[1].contentId, fileAddress('S', source))
})

test('missing file, changed canonical identity or unknown thread leaves the list in place and never guesses', async t => {
  for (const stat of [() => ({ ok: false }), () => { throw Error('private detail') },
    () => ({ ok: true, value: { absolutePath: '/another/' + source.label } })]) {
    const { nav, app, calls } = await setup(t, stat)
    await assert.rejects(nav.open(home, home, item, true), { labelKey: 'fileUnavailable' })
    await assert.rejects(nav.open(home, home, { ...item, id: 'gone' }, true), { labelKey: 'unknown' })
    assert.equal(app.panel(), home)
    assert.equal(nav.takePosition('S'), undefined)
    assert.equal(calls.length, 0)
  }
})

test('late stat replies cannot reopen a dismissed panel, unplugged client or switched session', async t => {
  for (const stop of ['close', 'session', 'dispose', 'escape']) {
    const started = Promise.withResolvers(), done = Promise.withResolvers()
    const { nav, app, calls, mount } = await setup(t, (_, __, signal) => { started.resolve(signal); return done.promise })
    const result = nav.open(home, home, item, true)
    const signal = await started.promise
    if (stop === 'close') app.show(null)
    if (stop === 'session') { mount('other'); mount('S') }
    if (stop === 'dispose') nav.dispose()
    if (stop === 'escape') assert.equal(nav.cancel(home), true)
    if (stop !== 'close') assert.ok(signal.aborted)
    done.resolve(ok())
    await result
    assert.equal(calls.length, 0)
  }
})

test('a more recent native navigation takes precedence, including line links in a floating tab', async t => {
  const { app, nav, sidebarRight } = await setup(t)
  await nav.open(home, home, item, true)
  const tab = sidebarRight.active()
  assert.equal(nav.receive('S', source, { ...tab, navigation: { revision: 0 } }), undefined)
  tab.navigation.revision++
  assert.equal(nav.receive('S', source, tab), undefined)
  app.show(home)
  sidebarRight.commandTarget = () => undefined
  await nav.open(home, home, item, true)
  sidebarRight.active().navigation = { revision: 3, params: { line: 42 } }
  assert.equal(nav.receive('S', source, sidebarRight.active()), undefined)
})

test('return preserves row action as data only, tracks reordering, and falls back to a neighbour after reading', async t => {
  const { nav } = await setup(t)
  const other = { id: item.id, source: file('/other/' + source.label) }
  const mark = { index: 1, key: JSON.stringify(['file', source.key]), id: item.id, action: 'file-quote', offset: 48 }
  await nav.open(home, { ...home, returnTo: mark, trigger: {}, leave: () => false }, item, false)
  const saved = nav.takePosition('S')
  assert.deepEqual(saved, { filter: 'open', scrollTop: 216, returnTo: mark })
  assert.equal(inboxReturnIndex([item, other], saved.returnTo), 0)
  assert.equal(inboxReturnIndex([other, other, item], saved.returnTo), 2)
  assert.equal(inboxReturnIndex([other], saved.returnTo), 0)
  assert.equal(inboxReturnIndex([], saved.returnTo), -1)
})

test('leaving a session drops an undelivered jump; filename-only opens supersede stale quotes', async t => {
  const { app, nav, mount, sidebarRight } = await setup(t)
  await nav.open(home, home, item, true)
  mount('other'); mount('S')
  assert.equal(nav.receive('S', source, sidebarRight.active()), undefined)
  app.show(home)
  await nav.open(home, home, item, true)
  app.show(home)
  await nav.open(home, home, item, false)
  assert.equal(nav.receive('S', source, sidebarRight.active()), undefined)
})
