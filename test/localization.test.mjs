import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { installLabels } from '../src/client/labels.js'
import { noteError, errorLabel } from '../src/client/errors.js'
import { displayLocation } from '../src/client/location.js'
import { chatSource, makeSelection } from '../src/chat/messages.js'
import { envelope, promptFor } from '../src/client/records.js'

const languages = ['en', 'zh', 'ja', 'es', 'fr', 'de', 'pt', 'ru']
const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8')
const slots = value => (value.match(/\{\w+\}/g) || []).sort()

function registry() {
  let active = 'en', tables, dispose
  const app = {}
  const listeners = new Set()
  const locale = {
    register(ns, data) {
      assert.equal(ns, 'dsh-margin-notes')
      tables = data
      return () => { tables = undefined }
    },
    bind() {
      return (key, params) => {
        const value = tables[active]?.[key] ?? tables.en[key]
        return value.replace(/\{(\w+)\}/g, (token, name) => params?.[name] ?? token)
      }
    },
    getSnapshot: () => active,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
  }
  installLabels({ locale, effect(init) { dispose = init() } }, app)
  return { app, tables, dispose, switchTo(id) { active = id; for (const fn of listeners) fn() } }
}

test('English is the no-service default, including labels, parameters, validation and review text', () => {
  const app = {}
  installLabels({}, app)
  assert.equal(app.t('note'), 'Comment')
  assert.equal(app.t('sendBatch', { n: 3 }), 'Send review (3)')
  assert.equal(errorLabel(app.t, noteError('errBlocked', { code: 'test' })), 'DSH rejected the review (test).')
  assert.match(promptFor({ reviewId: 'r', items: [], summary: '' }, 1024), /^Review r /)
  assert.equal(chatSource('test').label, 'Chat history')
})

test('all eight dictionaries and plugin listings are complete; formatting placeholders are invariant', async () => {
  const { tables, dispose } = registry()
  assert.deepEqual(Object.keys(tables).sort(), [...languages].sort())
  for (const [id, dict] of Object.entries(tables)) {
    assert.deepEqual(Object.keys(dict).sort(), Object.keys(tables.en).sort(), id)
    for (const [key, value] of Object.entries(dict)) {
      assert.ok(typeof value === 'string' && value.trim(), id + ':' + key)
      assert.deepEqual(slots(value), slots(tables.en[key]), id + ':' + key)
      if (!['zh', 'ja'].includes(id)) assert.doesNotMatch(value, /\p{Script=Han}/u)
    }
    const { meta } = JSON.parse(await read('locale/' + id + '.json'))
    assert.ok(meta.title.trim() && meta.description.trim(), id)
  }
  dispose()
})

test('switching languages updates existing errors and locations but never rewrites notes or excerpts', () => {
  const { app, tables, switchTo, dispose } = registry()
  const seen = []
  const unsub = app.subscribeLanguage(() => seen.push(app.language()))
  const selection = Object.freeze({ view: 'markdown', location: '渲染稿 4:6', text: '東京 · 6 月 18 日' })
  const drafts = [{ id: 'one', selection, text: 'Why? {n} $&' }]
  const error = noteError('errCount')
  const remote = Object.assign(Error('private path'), { code: 'margin-notes/unavailable' })
  const old = JSON.stringify(drafts)
  for (const id of [...languages, 'xx']) {
    switchTo(id)
    const expected = tables[id] ?? tables.en
    assert.equal(app.t('note'), expected.note)
    assert.equal(errorLabel(app.t, error), expected.errCount)
    assert.equal(errorLabel(app.t, remote), expected.errPermission)
    assert.equal(errorLabel(app.t, Error('private path')), expected.failure)
    assert.equal(displayLocation(app.t, selection), expected.rendered + ' 4:6')
    const request = envelope({ kind: 'file', label: '原文.md' }, drafts, '', undefined, app.t)
    assert.equal(request.items[0].label, '原文.md')
    assert.equal(request.items[0].quote, selection.text)
    assert.equal(request.items[0].text, drafts[0].text)
    assert.equal(request.items[0].location, displayLocation(app.t, selection))
    assert.equal(JSON.stringify(drafts), old)
  }
  unsub(); switchTo('en'); dispose()
  assert.deepEqual(seen, [...languages, 'xx'])
})

test('localized chat headers preserve offsets, paging controls and the history sharing boundary', () => {
  const { app, tables, switchTo } = registry()
  const rows = [{ role: 'user', seq: 4, text: 'Why?' }, { role: 'assistant', seq: 7, text: '回答' }]
  for (const id of languages) {
    switchTo(id)
    const selection = makeSelection(rows, { from: 4, to: 7, excluded: new Set(), clips: new Map() }, app.t)
    assert.ok(selection.text.startsWith(tables[id].pickerUser))
    for (const [i, message] of selection.messages.entries()) {
      assert.equal(selection.text.slice(message.quoteStart, message.quoteEnd), rows[i].text)
    }
    const history = JSON.stringify([{ question: 'old question', replies: ['old reply'] }])
    const drafts = [{ id: 'note', selection, text: 'now' }]
    const review = envelope(chatSource('c'), drafts, 'current', new Map([['note', history]]), app.t)
    assert.equal(review.items[0].label, tables[id].sourceLabel)
    const [instructions, json] = promptFor(review, 2048, app.t).split('\n')
    assert.doesNotMatch(instructions, /old question|old reply|\{\w+\}/)
    for (const key of ['annotation_reply', 'itemId', 'text', 'summary', 'annotation_checkpoint', 'field=history', 'nextCursor']) assert.ok(instructions.includes(key), id + ': ' + key)
    assert.deepEqual(JSON.parse(json).items[0].history, JSON.parse(history))
    review.items[0].quote = review.items[0].text = 'private'.repeat(800)
    const index = promptFor(review, 1024, app.t)
    assert.ok(index.length <= 1024 && index.includes('annotation_list') && index.includes('annotation_read'))
    assert.doesNotMatch(index, /private|old reply|old question/)
    assert.throws(() => promptFor(review, 12, app.t), { labelKey: 'errBudget' })
  }
})

test('each landing page has localized labels, a real image, and routes to every other language', async () => {
  const { tables } = registry()
  const suffix = id => id === 'en' ? '' : '.' + id
  for (const id of languages) {
    const home = 'README' + suffix(id) + '.md'
    const guide = 'guide' + suffix(id) + '.md'
    const page = await read(home), help = await read('docs/' + guide)
    const { meta } = JSON.parse(await read('locale/' + id + '.json'))
    assert.ok(page.startsWith('# ' + meta.title + '\n'))
    assert.ok(help.includes('../' + home) && page.includes('/docs/' + guide))
    for (const other of languages.filter(l => l !== id)) {
      assert.ok(page.includes('/README' + suffix(other) + '.md)'))
      assert.ok(help.includes('(guide' + suffix(other) + '.md)'))
    }
    for (const key of ['note', 'notes', 'stage', 'temporary', 'sendOne', 'unsent', 'docMarkdown', 'docSource']) {
      assert.ok(page.includes(tables[id][key]), id + ': ' + key)
    }
    const path = page.match(/!\[.+?\]\([^\s]*\/(docs\/review-flow(?:\.\w+)?\.png)\)/)?.[1]
    assert.ok(path && page.indexOf(path) < page.indexOf('\n## '), id)
    const file = await readFile(new URL('../' + path, import.meta.url))
    assert.equal(file.subarray(1, 4).toString(), 'PNG')
  }
})
