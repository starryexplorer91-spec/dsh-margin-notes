import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import React from 'react'
import { access, makeSelection, stillSelected, tooLong, visibleRows, LIMIT } from '../src/chat/messages.js'
import { jumpTo, pick } from '../src/chat/selection.js'

// Compile only our JSX in memory, in the same React realm as this test.
const dom = new JSDOM('<body></body>', { pretendToBeVisual: true })
const { window } = dom
const { document } = window
Object.assign(globalThis, { window, document, IS_REACT_ACT_ENVIRONMENT: true })
after(() => dom.window.close())
const { createRoot } = await import('react-dom/client')
const { act } = React
const buildResult = await build({
  entryPoints: [fileURLToPath(new URL('../src/chat/index.jsx', import.meta.url))],
  bundle: true, write: false, format: 'esm',
  plugins: [{ name: 'local-imports', setup(builder) {
    builder.onResolve({ filter: /^(react|react-dom|markdown-it)$/ }, ({ path }) => ({
      path: import.meta.resolve(path), external: true,
    }))
  } }],
})
const { registerChat } = await import('data:text/javascript;base64,' + Buffer.from(buildResult.outputFiles[0].contents).toString('base64'))

function user(seq, text) {
  return {
    target: 'chat', visibility: 'visible', key: 'node:' + seq, kind: 'user',
    data: { source: { kind: 'user' }, seq, messageId: 'm:' + seq,
      content: [{ type: 'text', text }, { type: 'file', text: 'NOT-FILE' }, { type: 'text', hidden: true, text: 'NOT-HIDDEN' }] },
  }
}

function answer(seq, text) {
  const blocks = [{ kind: 'reasoning', text: 'NOT-THINK' }, { kind: 'text', text }, { kind: 'tool-call', args: 'NOT-TOOL' }]
  const data = { status: 'settled', blocks, finalNode: { seq, messageId: 'm:' + seq, blocks } }
  const turn = { status: 'closed', end: { data: { reason: { kind: 'completed' } } },
    data: { get: key => key === 'turn-tail' ? { closing: data } : null } }
  return { target: 'chat', visibility: 'visible', kind: 'assistant-step', key: 'node:' + seq, data, location: { turn } }
}

function fixture(items = [user(1, '开场'), answer(2, '西门西门')]) {
  const nodes = new Map(items.map(n => [n.key, n]))
  const chat = { nodes, order: [...nodes.keys()] }
  const state = { sessionId: 'A', removed: false, subagent: null, openState: 'open', historyLoadStatus: 'idle' }
  const binding = { sessionId: 'A', session: { getSnapshot: () => state } }
  const slots = new Map(), handlers = []
  const ctx = {
    sessions: { binding: id => id === 'A' ? binding : undefined },
    uiConversation: {
      binding: b => {
        assert.equal(b, binding)
        return { target: key => { assert.equal(key, 'chat'); return { getSnapshot: () => chat } } }
      },
      userText: { createEvaluator: () => ({ text }) => text === 'NOT-SECRET'
        ? [{ id: 'secret', data: { masked: '••••' } }] : [{ id: 'text', data: { text } }] },
      interactions: {
        getSnapshot: () => handlers.map(h => h.id),
        register: h => { handlers.push(h); return () => handlers.splice(handlers.indexOf(h), 1) },
      },
    },
    effect: install => install(),
    slots: {
      inject: (_, register) => register(),
      register: (opts, entry) => { slots.set(opts.name, { opts, entry }); return () => slots.delete(opts.name) },
    },
  }
  return { ctx, chat, state, binding, handlers, slots }
}

test('range only projects human text and visible, completed closing replies', () => {
  const running = answer(11, 'NOT-STREAM'); running.data.status = 'running'
  const work = answer(12, 'NOT-WORK'); work.location.turn.data.get = () => ({ closing: answer(13, 'later').data })
  const abort = answer(14, 'NOT-ABORT'); abort.location.turn.end.data.reason.kind = 'aborted'
  const injected = user(15, 'NOT-CONTEXT'); injected.data.source.kind = 'injection'
  const interrupted = answer(16, 'NOT-STOP'); interrupted.data.finalNode.interrupted = true
  const { chat, ctx } = fixture([
    user(1, '问题'), user(2, 'NOT-SECRET'), answer(5, '去**西门**或[南门](https://NOT-URL)<span hidden>NOT-INLINE</span>![NOT-ALT](https://NOT-IMAGE "NOT-TITLE")\n\n<!-- NOT-HIDDEN -->'),
    { ...user(8, 'NOT-TOOL'), kind: 'tool' }, { ...user(9, 'NOT-PRIVATE'), visibility: 'hidden' },
    { ...user(10, '补充'), kind: 'steering' }, running, work, abort, injected, interrupted,
  ])
  const rows = visibleRows(ctx, chat)
  assert.deepEqual(rows.map(r => r.text), ['问题', '••••', '去西门或南门', '补充'])
  assert.doesNotMatch(JSON.stringify(rows), /NOT-/)
  chat.order.push('missing')
  assert.throws(() => visibleRows(ctx, chat), /select again/i)
})

test('186 messages: exclusions, partial boundaries, history growth and stale identity', () => {
  const { chat, ctx } = fixture(Array.from({ length: 186 }, (_, i) => user(i + 1,
    i === 0 ? 'NOT-FIRST头' : i === 185 ? '尾NOT-LAST' : [55, 99].includes(i) ? 'NOT-EXCLUDED' : '正文' + i)))
  const rows = visibleRows(ctx, chat)
  const opts = { from: 1, to: 186, excluded: new Set([56, 100]), clips: new Map([[1, [9, 10]], [186, [0, 1]]]) }
  const selection = makeSelection(rows, opts)
  assert.equal(selection.messages.length, 184)
  assert.match(selection.text, /^User · #1\n头/)
  assert.match(selection.text, /#186\n尾$/)
  assert.doesNotMatch(JSON.stringify(selection), /NOT-/)
  const append = user(187, 'NOT-LATER')
  chat.order.push(append.key); chat.nodes.set(append.key, append)
  assert.equal(stillSelected(ctx, chat, selection), true)
  assert.deepEqual(selection, makeSelection(visibleRows(ctx, chat), opts))
  chat.nodes.get('node:88').data.messageId = 'replacement'
  assert.equal(stillSelected(ctx, chat, selection), false)
  assert.equal(makeSelection(rows, { ...opts, from: 56, to: 56 }), null)
})

test('UTF-8 size is enforced without splitting an oversized excerpt', () => {
  const text = '中'.repeat(Math.floor(LIMIT / 3) + 1)
  const { chat, ctx } = fixture([user(1, text)])
  const selected = makeSelection(visibleRows(ctx, chat), { from: 1, to: 1, excluded: new Set(), clips: new Map() })
  assert.equal(selected.text, text)
  assert.ok(tooLong(selected.text))
  assert.ok(!tooLong('a'.repeat(LIMIT)))
})

function markup() {
  document.body.innerHTML = '<div id="header"></div><main data-conversation-session="A"><div data-chat-flow>' +
    '<section data-chat-node-key="node:2" data-chat-flow-kind="assistant-step">' +
    '<div data-variant="think"><p data-text-interaction-source>NOT-THINK</p></div>' +
    '<p id="public" data-text-interaction-source>西门<strong>西</strong>门</p></section>' +
    '<div data-text-interaction-surface aria-hidden="false"><div data-slot="conversation.chat.text-interaction">' +
    '<button id="quote">引用</button></div></div></div></main>'
  return document.getElementById('public')
}
function select(start, a, end, b) {
  const sel = document.getSelection()
  sel.removeAllRanges()
  sel.setBaseAndExtent(start, a, end, b)
}

test('reverse DOM range at second occurrence, exact return and scope enforcement', async () => {
  const { ctx, state, binding } = fixture()
  const p = markup()
  const first = p.querySelector('strong').firstChild
  select(p.lastChild, 1, first, 0)
  const { selection } = pick(ctx, 'A', document)
  assert.equal(selection.text, '西门')
  assert.doesNotMatch(JSON.stringify(selection), /NOT-|prefix|suffix/)
  let jumped = false
  first.parentElement.scrollIntoView = () => { jumped = true }
  assert.equal(await jumpTo(ctx, 'A', selection), true)
  assert.ok(jumped)
  p.lastChild.textContent = '口'
  assert.equal(await jumpTo(ctx, 'A', selection), false)
  const secret = document.querySelector('[data-variant=think] p').firstChild
  select(secret, 0, secret, 5)
  assert.equal(pick(ctx, 'A', document), null)
  select(secret, 0, first, 1)
  assert.equal(pick(ctx, 'A', document), null)
  select(first, 0, first, 1)
  p.closest('main').dataset.conversationSession = 'B'
  assert.equal(pick(ctx, 'A', document), null)
  assert.equal(pick(ctx, 'B', document), null)
  assert.equal(access(ctx, 'A', { ...binding }), null)
  state.removed = true
  assert.equal(access(ctx, 'A'), null)
})

function mount(t) {
  const p = markup()
  const f = fixture()
  const calls = []
  const action = props => React.createElement(React.Fragment, null, React.createElement('button', {
    onClick: () => { calls.push(props); props.dismiss?.() },
  }, props.selection ? '批注' : '清单'), !props.selection && React.createElement('button', {
    onClick: event => props.onPick(event.currentTarget.getBoundingClientRect()),
  }, '选消息'))
  registerChat(f.ctx, action)
  const host = { sessionId: 'A', useSession: select => select(f.state) }
  const root = createRoot(document.getElementById('header'))
  const header = f.slots.get('conversation.session.header.utilities')
  act(() => root.render(React.createElement(header.entry, host)))
  t.after(() => { act(() => root.unmount()); document.getSelection().removeAllRanges() })
  return { ...f, p, calls, root, host }
}
const click = el => act(() => el.click())
const button = (text, root = document) => [...root.querySelectorAll('button')].find(b => b.textContent === text)
const event = (node, type, extra = {}) => node.dispatchEvent(
  Object.assign(new window.Event(type, { bubbles: true, cancelable: true }), extra))

test('quote wins independently of order; our sibling waits for release, never takes copy or context menu', t => {
  const { p, handlers, calls } = mount(t)
  const frames = new Map()
  const raf = t.mock.method(window, 'requestAnimationFrame', fn => { frames.set(fn, fn); return fn })
  t.mock.method(window, 'cancelAnimationFrame', id => frames.delete(id))
  const flush = () => act(() => { for (const fn of frames.values()) fn(); frames.clear() })
  handlers.push({ id: 'quote' })
  act(() => {
    event(p, 'pointerdown', { button: 0 })
    select(p.firstChild, 0, p.firstChild, 2)
    event(document, 'selectionchange')
  })
  flush()
  assert.equal(button('批注'), undefined)
  const request = { trigger: 'selection', hasSelection: true, sessionId: 'A', readText: () => '西门', open: assert.fail }
  handlers[0].onInteraction(request)
  act(() => { event(p, 'pointerup') }); flush()
  const native = button('引用')
  assert.ok(native.closest('[data-text-interaction-surface]').contains(button('批注')))
  assert.equal(event(p, 'copy'), true)
  assert.equal(event(p, 'contextmenu'), true)
  act(() => { event(p, 'keydown', { key: 'Escape' }) })
  assert.equal(button('批注'), undefined)
  act(() => { event(p, 'keydown', { key: 'Shift' }); event(document, 'selectionchange') }); flush()
  assert.equal(button('批注'), undefined)
  act(() => { event(p, 'keyup', { key: 'Shift' }) }); flush()
  click(button('批注'))
  assert.equal(calls[0].selection.text, '西门')
  assert.equal(calls[0].source.key, 'A')
  assert.equal(document.getSelection().toString(), '西门')
  assert.equal(button('引用'), native)
  assert.equal(button('批注'), undefined)
  assert.ok(raf.mock.callCount())
})

test('without quote, only a valid selection can open the keyed native fallback', t => {
  const { p, handlers, slots, host, root, calls } = mount(t)
  const surface = slots.get('conversation.chat.text-interaction')
  assert.equal(surface.opts.key, handlers[0].id)
  assert.notEqual(handlers[0].id, 'quote')
  select(p.firstChild, 0, p.firstChild, 2)
  let opened = 0, dismissed = 0
  const request = { trigger: 'selection', hasSelection: true, sessionId: 'A', readText: () => '西门', open: () => opened++ }
  handlers[0].onInteraction({ ...request, trigger: 'contextmenu' })
  handlers[0].onInteraction({ ...request, readText: () => ' ' })
  handlers[0].onInteraction(request)
  assert.equal(opened, 1)
  act(() => root.render(React.createElement(surface.entry, { ...host, readText: request.readText, dismiss: () => dismissed++ })))
  click(button('批注'))
  assert.equal(dismissed, 1)
  assert.equal(calls[0].selection.text, '西门')
})

test('picker only shares the highlighted slice and refuses stale rows', t => {
  const { chat, calls } = mount(t)
  click(button('选消息'))
  const row = document.querySelector('dialog li')
  assert.ok(document.querySelector('#header dialog[open]'))
  click(row.querySelector('input'))
  click(row.querySelector('.dmnc-preview'))
  const field = row.querySelector('textarea')
  act(() => {
    field.focus()
    field.setSelectionRange(1, 2)
    event(field, 'mouseup')
  })
  click(button('批注', document.querySelector('dialog')))
  assert.equal(calls[0].selection.text, '场')
  assert.doesNotMatch(JSON.stringify(calls[0].selection), /开场/)
  click(button('选消息'))
  click(document.querySelector('dialog li input'))
  chat.nodes.get('node:1').data.content[0].text = 'changed'
  click(button('批注', document.querySelector('dialog')))
  assert.equal(calls.length, 1)
  assert.match(document.querySelector('dialog [role=alert]').textContent, /select again/i)
})

test('picker loads earlier history, excludes a middle message and keeps the header action', async t => {
  const { chat, state, binding, calls } = mount(t)
  state.hasMore = true
  binding.session.loadOlder = async () => {
    const row = user(0, '更早')
    chat.nodes.set(row.key, row); chat.order.unshift(row.key); state.hasMore = false
  }
  click(button('清单'))
  assert.equal(calls[0].selection, undefined)
  assert.equal(typeof calls[0].jump, 'function')
  click(button('选消息'))
  await act(async () => { button('Load earlier messages').click() })
  const rows = document.querySelectorAll('dialog li')
  assert.equal(rows.length, 3)
  click(button('Start range', rows[0]))
  assert.match(document.querySelector('dialog [role=status]').textContent, /#0/)
  click(button('End range', rows[2]))
  click(rows[1].querySelector('input'))
  click(button('Start range', rows[2]))
  click(button('End range', rows[0]))
  assert.equal(rows[1].querySelector('input').checked, false)
  assert.match(document.querySelector('dialog [role=status]').textContent, /Selected: 2/)
  click(button('批注', document.querySelector('dialog')))
  assert.equal(document.querySelector('dialog'), null)
  assert.equal(calls[1].selection.text, 'User · #0\n更早\n\nAssistant · #2\n西门西门')
  assert.doesNotMatch(JSON.stringify(calls[1].selection), /开场/)
})

test('saved chat clips use their original omission marker and reject a changed passage', () => {
  const { ctx, chat } = fixture([user(1, 'unavailable reference')])
  let text = 'after'
  ctx.uiConversation.userText.createEvaluator = () => () => [
    { id: 'unknown-reference', data: { text: 'not for export' } }, { id: 'text', data: { text } },
  ]
  const current = makeSelection(visibleRows(ctx, chat), { from: 1, to: 1, excluded: new Set(), clips: new Map([[1, [3, 8]]]) })
  assert.equal(current.text, 'after')
  assert.equal(current.projection, 2)
  const start = '〔引用已省略〕'.length
  const old = { text: 'after', messages: [{ ...current.messages[0], start, end: start + 5 }] }
  assert.ok(stillSelected(ctx, chat, old))
  assert.ok(stillSelected(ctx, chat, current))
  assert.equal(stillSelected(ctx, chat, { ...current, projection: 3 }), false)
  text = 'other'
  assert.equal(stillSelected(ctx, chat, old), false)
  assert.equal(stillSelected(ctx, chat, current), false)
})
