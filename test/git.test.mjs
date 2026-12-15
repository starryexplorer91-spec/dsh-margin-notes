import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { parsePatch, relatedEdits, gitLocation } from '../src/document/git.js'
import { locate } from '../src/document/text.js'
import { gitReader } from '../src/client/git.js'

// Use the production text projection (no mounted view).
const bundled = await build({
  entryPoints: [fileURLToPath(new URL('../src/document/render.jsx', import.meta.url))],
  write: false, bundle: true, format: 'esm', define: { 'process.env.NODE_ENV': '"production"' },
})
const { markdownText } = await import('data:text/javascript;base64,' + Buffer.from(bundled.outputFiles[0].contents).toString('base64'))
const sha = s => createHash('sha256').update(s.replace(/\r\n?/g, '\n')).digest('hex')
const diff = (base, work, patch) => ({ baseHash: sha(base), workHash: sha(work), patch })
const index = (text, view = 'source') => ({ view, text, eof: true, stamps: new Map() })
function quote(original, text, view = 'source') {
  const start = original.indexOf(text), end = start + text.length
  assert.ok(start >= 0)
  return { text, view, start, end, extent: original.length, prefix: original.slice(Math.max(0,start - 32), start),
    suffix: original.slice(end, end + 32) }
}

test('split consecutive edits from one hunk without attributing unrelated changes to this comment', () => {
  const patch = '@@ -11,4 +11,4 @@ PRIVATE\n-入口：西门\n+入口：南门\n 不变\n-PRIVATE 1\n+PRIVATE 2\n 尾行\n'
  const hunks = parsePatch(patch)
  const edits = relatedEdits(hunks, {text: '西门', view:'source'})
  assert.deepEqual(edits, [{from:10, to:10, before:['入口：西门'], after:['入口：南门']}])
  assert.deepEqual(relatedEdits(hunks, {text: '无关'}), [])
  assert.deepEqual(relatedEdits(hunks, {text: '南门'}), edits)
  assert.deepEqual(relatedEdits(parsePatch(patch + patch), {text: '西门'}), [])
  for (const invalid of ['not a patch',patch.slice(0,-1),patch.replace('-11,4','-11,5'),'@@ -0 +0 @@\n-a\n+b\n']) {
    assert.deepEqual(parsePatch(invalid),[])
  }
})

const before = 'a\n入口：西门\n公告\n', after = 'a\n入口：南门\n公告\n'
const patch = '@@ -1,3 +1,3 @@\n a\n-入口：西门\n+入口：南门\n 公告\n'
const selected = Object.freeze(quote(before,'西门'))
test('Git assists a jump, but cannot silently re-authorize the old quote or use a stale preview', async () => {
  const current = index(after), git = diff(before, after, patch)
  const jump = await gitLocation(current, after, selected, git)
  assert.equal(after.slice(jump.start,jump.end),'入口：南门')
  assert.equal(locate(current,selected),null)
  assert.equal(selected.text,'西门')
  assert.equal(await gitLocation(current, after + 'x', selected, git), null)
  assert.equal(await gitLocation(index(after + 'x'), after, selected, git), null)
  assert.equal(await gitLocation({...current,eof:false}, after, selected, git), null)
  assert.equal(await gitLocation(current,after,selected,{...git,baseHash:sha('other')}),null)
  assert.equal(await gitLocation(current,after,{...selected,prefix:'bogus'},git),null)
  assert.equal(await gitLocation(current,after,selected,null),null)
})

test('an isolated occurrence elsewhere is neither a relocation nor a related change', async () => {
  const base = '入口：西门\na\nb\nc\nd\n尾行\n', work = 'a\nb\nc\nd\n出口：西门\n'
  const changed = '@@ -1 +0,0 @@\n-入口：西门\n@@ -6 +5 @@\n-尾行\n+出口：西门\n'
  const sel = quote(base,'西门')
  assert.equal(await gitLocation(index(work),work,sel,diff(base,work,changed)),null)
  assert.deepEqual(relatedEdits(parsePatch('@@ -1 +1 @@\n-出口：西门\n+出口：南门\n'),sel),[])
})

test('verified context rows can recover an unchanged quote when an adjacent line changed', async () => {
  const sel = quote(before,'公告'), view = index(after)
  assert.equal(locate(view,sel),null)
  const jump = await gitLocation(view,after,sel,diff(before,after,patch))
  assert.equal(after.slice(jump.start,jump.end),'公告')
})

test('verify both hashes with insertions, CRLF, multiple hunks, deletion and no final newline', async () => {
  const old = 'old\r\nb\r\nc\r\ntext\r\nend', work = 'start\r\nold\r\nb\r\nc\r\nchanged\r\nend'
  const p = '@@ -0,0 +1 @@\n+start\r\n@@ -4,2 +5,2 @@\n-text\r\n+changed\r\n end\n\\ No newline at end of file\n'
  const view = index(work.replace(/\r/g,''))
  const sel = quote(old.replace(/\r/g,''),'text')
  const jump = await gitLocation(view, work, sel, diff(old,work,p))
  assert.equal(view.text.slice(jump.start,jump.end),'changed')
  const gone = 'a\n公告\n', removed = '@@ -1,3 +1,2 @@\n a\n-入口：西门\n 公告\n'
  assert.equal(await gitLocation(index(gone),gone,selected,diff(before,gone,removed)),null)
})

test('Markdown uses the rendered words rather than a raw line offset; repeated replacements stay unresolved', async () => {
  const old = '# 标题\n\n入口：[**西门**](https://example.org)\n\n尾行\n'
  const work = old.replace('西门','南门')
  const changes = '@@ -3 +3 @@\n-入口：[**西门**](https://example.org)\n+入口：[**南门**](https://example.org)\n'
  assert.equal(markdownText(old),'标题\n\n入口：西门\n\n尾行')
  const sel = quote(markdownText(old),'入口：西门','markdown')
  const visible = index(markdownText(work),'markdown')
  const result = await gitLocation(visible,work,sel,diff(old,work,changes),markdownText)
  assert.equal(visible.text.slice(result.start, result.end),'入口：南门')
  const duplicate = '入口：南门\n\n'
  const twice = duplicate + work, page = index(markdownText(twice),'markdown')
  assert.equal(await gitLocation(page,twice,quote(markdownText(duplicate + old),'入口：西门','markdown'),
    diff(duplicate + old,twice,changes.replace('-3 +3','-5 +5')),markdownText),null)
})

test('no Git for chats, lost files or temporary reviewer; only overlapping reads coalesce', async () => {
  const calls = [], bridge = { async git(...args) { calls.push(args); return {patch} } }
  const compare = gitReader(bridge,{ isReviewer: id => id === 'temp' })
  const source = {kind:'file', key:'/a.md', path:'/a.md'}
  assert.equal(await compare({...source,kind:'chat'},'s'),null)
  assert.equal(await compare({...source,key:'other'},'s'),null)
  assert.equal(await compare(source,'temp'),null)
  assert.deepEqual(await Promise.all([compare(source,'s'),compare(source,'s')]),[{patch},{patch}])
  assert.deepEqual(calls,[['s','/a.md']])
  bridge.git = async () => { throw Error('unavailable') }
  assert.equal(await compare(source,'s'),null)
})
