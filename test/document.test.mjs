import test from 'node:test'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { JSDOM } from 'jsdom'
import React, { act } from 'react'
import { indexText, locate, makeRange, quoteRange } from '../src/document/text.js'
import { watchSelection } from '../src/document/selection.js'
import { matchRanges, paintRanges, pinWidth, showMark } from '../src/document/marks.js'

// Exercise the actual JSX registrations without installing a plugin or writing
// build products. External React is shared with the jsdom test renderer.
const require = createRequire(import.meta.url)
const bundle = await build({
  entryPoints: [fileURLToPath(new URL('../src/document/index.jsx', import.meta.url))],
  write: false, bundle: true, format: 'esm', loader: { '.css': 'empty' },
  plugins: [{ name: 'dependencies', setup(b) {
    b.onResolve({ filter: /^(react|markdown-it)$/ }, args => ({
      path: pathToFileURL(require.resolve(args.path)).href, external: true,
    }))
  } }],
})
const { registerDocuments } = await import('data:text/javascript;base64,' +
  Buffer.from(bundle.outputFiles[0].contents).toString('base64'))

function preview(t, view, text, options = {}) {
  const { window } = new JSDOM('<main></main>')
  const { document } = window
  Object.assign(globalThis, { window, document, IS_REACT_ACT_ENVIRONMENT: true })
  const { createRoot } = require('react-dom/client')
  const root = createRoot(document.querySelector('main'))
  const disposers = [], definitions = new Map(), slots = new Map()
  const calls = [], opened = [], edits = []
  const controls = { marks: [], focus: null, open: id => opened.push(id), select: (...args) => calls.push(args) }
  let port
  const host = {
    sessionId: 'A', resourceAddress: 'dsh-resource://file/session/A/article.md',
    useResource: address => {
      assert.equal(address, host.resourceAddress)
      return { value: { absolutePath: '/documents/article.md' } }
    },
    content: { kind: 'text', text, eof: true }, wrap: true,
    scrollportRef: value => { port = value }, ...options,
  }
  const slot = 'sidebar.right.tab.document'
  registerDocuments({
    effect: setup => disposers.push(setup()),
    documentPreviews: { register(definition) {
      definitions.set(definition.id, definition)
      return () => definitions.delete(definition.id)
    } },
    slots: {
      inject(name, setup) { assert.equal(name, slot); return setup() },
      register({ name, key }, component) {
        assert.equal(name, slot)
        slots.set(key, component)
        return () => slots.delete(key)
      },
    },
  }, props => {
    edits.push(props)
    return props.children(controls)
  })
  const component = slots.get('dsh-margin-notes/' + view)
  function render(updates = {}, props = {}) {
    Object.assign(controls, updates)
    Object.assign(host, props)
    act(() => root.render(React.createElement(component, host)))
  }
  t.after(() => {
    act(() => root.unmount())
    assert.equal(port, null)
    disposers.forEach(dispose => dispose())
    assert.equal(slots.size + definitions.size, 0)
    window.close()
    delete globalThis.document
    delete globalThis.window
    delete globalThis.IS_REACT_ACT_ENVIRONMENT
  })
  render()
  const article = document.querySelector('article')
  return { window, document, article, port, definitions, slots, edits, render, calls, opened }
}

function range(from, start, to, end) {
  const r = from.ownerDocument.createRange()
  r.setStart(from, start)
  r.setEnd(to, end)
  return r
}

function projection(text, eof = true) {
  const root = new JSDOM('<article></article>').window.document.querySelector('article')
  root.textContent = text
  return indexText(root, 'source', eof)
}

test('keyed previews use native paging, wrapping and a Host absolute identity across sessions', t => {
  const { definitions, slots, edits, render, port, document } = preview(t, 'source', 'text')
  assert.equal(definitions.size, 2)
  for (const [id, def] of definitions) {
    assert.ok(slots.has(id))
    assert.equal(def.loading, 'text-pages')
    assert.equal(def.priority, 'extension')
    assert.match(def.title(), /Notes · (Source|Markdown)/)
    if (def.extensions.includes('md')) {
      assert.ok(def.extensions.includes('markdown'))
      assert.ok(!def.wrap && !def.sourceLines)
    } else {
      for (const ext of ['txt', 'log', 'py', 'go', 'js', 'ts', 'css', 'html', 'json', 'toml', 'yaml']) {
        assert.ok(def.extensions.includes(ext))
      }
      assert.ok(def.wrap && def.sourceLines)
      assert.ok(!def.extensions.includes('pdf'))
    }
  }
  assert.equal(port, document.querySelector('.mn-doc-port'))
  assert.equal(edits[0].sessionId, 'A')
  assert.equal(edits[0].host.sessionId, 'A')
  assert.deepEqual(edits[0].source, { kind: 'file', key: '/documents/article.md', path: '/documents/article.md', label: 'article.md' })
  render({}, { sessionId: 'B', resourceAddress: 'dsh-resource://file/session/B/other/../article.md' })
  assert.equal(edits.at(-1).sessionId, 'B')
  assert.equal(edits.at(-1).source.key, edits[0].source.key)
  const count = edits.length
  render({}, { useResource: () => ({ value: { absolutePath: 'article.md' } }) })
  assert.equal(edits.length, count)
  assert.match(document.body.textContent, /Read only/)
})

test('Markdown is inert, and quotations span emphasis, links, soft breaks and adjacent paragraphs', t => {
  const input = '# 标题\n\n请从**西门**[入场](https://example.com)\n第二行\n\n下一段\n\n' +
    '![说明](https://example.com/private.png)\n\n<img onerror="oops()"><script>alert(1)</script>\n\n' +
    '[禁用](javascript:alert(1))\n\n~~~js\nconsole.log(42)\n~~~'
  const { article } = preview(t, 'markdown', input)
  assert.equal(article.querySelector('script,img,iframe,object,style,link,[src],[onerror]'), null)
  assert.equal(article.querySelectorAll('a[href]').length, 1)
  assert.equal(article.querySelector('a').rel, 'noopener noreferrer')
  assert.match(article.textContent, /说明/)
  assert.ok(!article.textContent.includes('private.png'))
  assert.equal(article.querySelector('pre code').textContent, 'console.log(42)')
  const index = indexText(article, 'markdown')
  const [p, next] = article.querySelectorAll('p')
  const short = quoteRange(index, range(p.firstChild, 1, p.querySelector('strong').firstChild, 2))
  assert.equal(short.text, '从西门')
  const quote = quoteRange(index, range(p.firstChild, 1, next.firstChild, 2))
  assert.equal(quote.text, '从西门入场\n第二行\n\n下一')
  assert.equal(index.text.slice(quote.start, quote.end), quote.text)
  const stored = JSON.parse(JSON.stringify(quote))
  const restored = makeRange(index, locate(index, stored))
  assert.deepEqual(quoteRange(index, restored), quote)
  const all = article.ownerDocument.createRange()
  all.selectNodeContents(p)
  assert.equal(quoteRange(index, all).text, '请从西门入场\n第二行')
})

test('raw source and multi-line copy preserve blank lines and emoji, with no gutters or counters', t => {
  const text = '  中文📝\n\n第三行\n<img src=x onerror=x>'
  const { article, port, render } = preview(t, 'source', text.replaceAll('\n', '\r\n'))
  const rows = article.querySelectorAll('[data-textpreview-line]')
  assert.equal(rows.length, 4)
  assert.equal(rows[2].getAttribute('data-textpreview-line'), '3')
  assert.equal(article.textContent, text)
  assert.equal(article.querySelector('img'), null)
  const index = indexText(article, 'source')
  const selected = range(rows[0].firstChild, 2, rows[2].firstChild, 2)
  const quote = quoteRange(index, selected)
  assert.equal(quote.text, '中文📝\n\n第三')
  assert.equal(quote.location, 'L1:3–3:2')
  assert.equal(selected.toString(), quote.text)
  assert.equal(quoteRange(index, range(rows[0].firstChild, 0, rows[0].firstChild, 2)), null)
  assert.equal(quoteRange(index, range(rows[0].firstChild, 2, port, 1)), null)
  render({}, { wrap: false })
  assert.equal(port.dataset.wrap, 'false')
  assert.equal(article.textContent, text)
})

test('anchors verify repeated passages, resist ambiguous edits and wait for unloaded pages', () => {
  const paragraph = '甲'.repeat(40) + '门' + '乙'.repeat(40)
  const text = paragraph + '\n' + paragraph
  const old = projection(text)
  const start = text.lastIndexOf('门')
  const quote = quoteRange(old, makeRange(old, { start, end: start + 1 }))
  assert.equal(quote.prefix.length, 32)
  assert.equal(quote.suffix.length, 32)
  assert.equal(locate(projection(text), quote).start, start)
  assert.equal(locate(projection('新版：' + text), quote), null)
  assert.equal(locate(projection(text + paragraph), quote), null)
  assert.equal(locate(projection(paragraph, false), quote), null)
  const unique = projection('从西门进，还是西门出？')
  const second = quoteRange(unique, makeRange(unique, { start: 7, end: 9 }))
  assert.equal(second.text, '西门')
  assert.equal(locate(projection('说明：' + unique.text), second).start, 10)
  assert.equal(locate(projection('从西门进，还是南门出？'), second), null)
  const beforeEOF = projection(unique.text, false)
  const partial = quoteRange(beforeEOF, makeRange(beforeEOF, { start: 7, end: 9 }))
  assert.equal(locate(projection(unique.text + '\n又一页', false), partial).start, 7)
  const long = projection('甲'.repeat(120000))
  assert.equal(quoteRange(long, makeRange(long, { start: 2, end: 119999 })).text.length, 119997)
})

test('release endpoint follows forward, reverse and keyboard selection, never a still-held pointer', () => {
  const { window } = new JSDOM('<main><article>请从<strong>西门</strong>入场</article></main>')
  const { document, MouseEvent, Event, KeyboardEvent } = window
  const body = document.querySelector('article')
  const first = body.firstChild, bold = body.querySelector('strong').firstChild, last = body.lastChild
  const sel = document.getSelection()
  const index = indexText(body, 'markdown')
  const calls = [], warnings = []
  const queue = new Map()
  let id = 0
  window.requestAnimationFrame = cb => { queue.set(++id, cb); return id }
  window.cancelAnimationFrame = key => queue.delete(key)
  function flush() {
    for (const [i, fn] of queue) { queue.delete(i); fn() }
  }
  window.Range.prototype.getBoundingClientRect = function () {
    const x = this.startContainer === first ? 10 : this.startContainer === bold ? 42 : 75
    return new window.DOMRect(x + this.startOffset, 48, 0, 18)
  }
  const dispose = watchSelection(() => index, body.parentNode, (...args) => calls.push(args), msg => warnings.push(msg))
  function change(a, i, b, j) {
    sel.setBaseAndExtent(a, i, b, j)
    document.dispatchEvent(new Event('selectionchange'))
    flush()
  }
  body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))
  body.dispatchEvent(new Event('blur')) // another control loses focus mid-gesture
  change(bold, 2, first, 1)
  assert.equal(calls.length, 0)
  window.dispatchEvent(new MouseEvent('mouseup'))
  flush()
  assert.equal(calls.at(-1)[0].text, '从西门')
  assert.equal(calls.at(-1)[1].left, 11)
  body.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }))
  assert.deepEqual(calls.at(-1), [null])
  change(first, 1, last, 2)
  assert.equal(calls.length, 2)
  window.dispatchEvent(new MouseEvent('pointerup'))
  flush()
  assert.equal(calls.at(-1)[0].text, '从西门入场')
  assert.equal(calls.at(-1)[1].left, 77)
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  assert.deepEqual(calls.at(-1), [null])
  document.dispatchEvent(new KeyboardEvent('keydown', { shiftKey: true, key: 'ArrowRight' }))
  change(first, 1, bold, 1)
  assert.equal(calls.at(-1)[0].text, '从西')
  change(first, 1, first, 1)
  assert.deepEqual(calls.at(-1), [null])
  change(first, 1, body.parentNode, 1)
  assert.equal(warnings.at(-1), 'docRange')
  change(first, 1, bold, 2)
  window.dispatchEvent(new Event('blur'))
  assert.deepEqual(calls.at(-1), [null])
  dispose()
  const count = calls.length
  change(first, 0, last, 2)
  assert.equal(calls.length, count)
  window.close()
})

test('resolved read notes leave no range, warning or gutter width except an explicit lookup', () => {
  const archived = { id: 'a', resolved: true, number: 12345, unread: 0 }
  const pending = { id: 'p', pending: true, number: 22 }
  const unread = { ...archived, unread: 1 }
  const reopened = { ...archived, resolved: false }
  assert.equal(showMark({ resolved: true }), false)
  assert.deepEqual([archived, unread, reopened, pending].filter(showMark), [unread, reopened, pending])
  assert.equal(pinWidth([archived, pending]), pinWidth([pending]))
  assert.ok(pinWidth([unread]) > pinWidth([pending]))
  const index = { view: 'source', text: '' }
  assert.deepEqual(matchRanges(index, [archived]), { ranges: [], missing: [] })
  assert.deepEqual(matchRanges(index, [archived], null, { id: 'a' }).missing, [archived])
  assert.deepEqual(matchRanges(index, [archived], null, { id: 'b' }).missing, [])
  assert.deepEqual(matchRanges(index, [unread, pending]).missing, [unread, pending])
  assert.deepEqual(matchRanges(index, [reopened]).missing, [reopened])
})

test('overlapping pins stay outside the text, open discussions and honor focus once per nonce', t => {
  const { document, window, article, port, render, opened } = preview(t, 'markdown', '请从**西门**入场。')
  Object.defineProperty(port, 'clientHeight', { value: 150 })
  window.Range.prototype.getBoundingClientRect = () => new window.DOMRect(80, 250 - port.scrollTop, 0, 20)
  window.Range.prototype.getClientRects = () => [new window.DOMRect(80, 250 - port.scrollTop, 40, 20)]
  const index = indexText(article, 'markdown')
  const selection = quoteRange(index, makeRange(index, { start: 2, end: 4 }))
  const marks = [
    { id: 'a', number: 1, pending: true, selection },
    { id: 'b', number: 2, resolved: true, unread: 1, selection },
  ]
  render({ marks, activeSelection: selection })
  const pins = document.querySelectorAll('.mn-doc-pin')
  assert.equal(pins.length, 2)
  assert.ok(parseFloat(pins[0].style.top) < parseFloat(pins[1].style.top))
  assert.equal(pins[0].dataset.state, 'pending')
  assert.equal(pins[1].dataset.state, 'resolved')
  assert.equal(pins[1].dataset.unread, '1')
  assert.equal(pins[0].textContent, '')
  assert.equal(port.textContent, '请从西门入场。')
  assert.ok(document.querySelector('.mn-doc-band[data-state=active]'))
  pins[1].click()
  assert.equal(opened.at(-1), 'b')
  article.querySelector('strong').dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: 88, clientY: 255 }))
  assert.equal(opened.at(-1), 'a')
  const read = { ...marks[1], unread: 0 }
  render({ marks: [read], activeSelection: null })
  assert.equal(document.querySelector('.mn-doc-pin, .mn-doc-band'), null)
  article.querySelector('strong').dispatchEvent(new window.MouseEvent('click', { bubbles: true, clientX: 88, clientY: 255 }))
  assert.deepEqual(opened, ['b', 'a'])
  render({ focus: { id: 'b', nonce: 1 } })
  assert.equal(port.scrollTop, 200)
  assert.ok(document.querySelector('.mn-doc-band[data-state=active]'))
  assert.equal(document.querySelector('.mn-doc-pin'), null)
  port.scrollTop = 0
  render({ marks })
  render({ focus: { id: 'a', nonce: 1 } })
  assert.equal(port.scrollTop, 200)
  port.scrollTop = 0
  render({ focus: { id: 'a', nonce: 1 }, marks: marks.slice() })
  assert.equal(port.scrollTop, 0)
  render({ focus: { id: 'a', nonce: 2 } })
  assert.equal(port.scrollTop, 200)
  render({}, { content: { kind: 'text', text: '已修改', eof: false } })
  assert.equal(document.querySelectorAll('.mn-doc-pin').length, 0)
  assert.match(port.textContent, /Checking as more text loads/)
  render({}, { content: { kind: 'text', text: '已修改', eof: true } })
  assert.match(port.textContent, /Source not found/)
})

test('native highlights release only the current view’s ranges', () => {
  const win = { CSS: { highlights: new Map() }, Highlight: class extends Set {} }
  const a = {}, b = {}
  const clearA = paintRanges(win, [{ range: a, kind: 'posted' }])
  const clearB = paintRanges(win, [{ range: b, kind: 'posted' }])
  const group = win.CSS.highlights.get('mn-doc-posted')
  assert.equal(group.size, 2)
  clearA()
  assert.ok(group.has(b))
  assert.ok(!group.has(a))
  clearB()
  assert.equal(win.CSS.highlights.size, 0)
})
