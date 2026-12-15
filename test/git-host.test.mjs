import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, realpath, rm, writeFile, symlink, readdir, stat } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, dirname, resolve, basename } from 'node:path'
import { pathToFileURL } from 'node:url'
import { fixture, nativeServices, releaseFile } from './in-memory.mjs'
import { gitLocation } from '../src/document/git.js'
const { gitComparison } = await import(releaseFile('src/host/git.js'))

const sdk = process.env.DSH_NOTE_MODULES
const load = name => import(pathToFileURL(resolve(sdk, name, 'lib/index.js')))
const digest = text => createHash('sha256').update(text.replace(/\r\n/g, '\n')).digest('hex')

test('Unavailable Git services fail silently', async () => {
  assert.equal(await gitComparison({}, 'x', '/missing'), null)
})

test('Only compare tracked regular text to HEAD, using local DSH services', { skip: !sdk || process.platform === 'win32' }, async t => {
  const { Context } = await load('cordis')
  const { LocalSubprocessRuntime } = await load('dsh-subprocess-local')
  const { LocalFileSystem } = await load('dsh-fs-local')
  const { WorkspaceFiles } = await load('dsh-api-workspace-files')
  const ctx = new Context()
  const fs = new LocalFileSystem(ctx, { diffBasisMaxBytes: 2 ** 20 })
  new LocalSubprocessRuntime(ctx)
  const subprocess = ctx.get('subprocess')
  const workspaceFiles = Object.assign(Object.create(WorkspaceFiles.prototype), { ctx: { fs }, config: { maxFileBytes: 2 ** 20 } })
  const tmp = await realpath(tmpdir())
  const root = await mkdtemp(join(tmp, 'margin-git-'))
  t.after(async () => {
    assert.equal(await realpath(root), root)
    assert.equal(dirname(root), tmp)
    assert.match(basename(root), /^margin-git-[A-Za-z0-9]{6}$/)
    await rm(root, { recursive: true })
  })
  t.after(() => ctx.fiber.dispose())
  const session = { id: 's', header: { id: 's', createdAt: 1 } }
  const agent = { id: 's', session, ctx: {} }
  const registry = { archivedSessionIds: [], list: () => [{ path: root, sessionIds: ['s'] }] }
  const services = { fs, subprocess, workspaceFiles, sessions: new Map([['s', session]]),
    workingDirectory: { host: () => undefined }, sandboxPolicy: { resolve: () => ({ workspaceRoot: root }) } }
  const host = { agents: new Map([['s', agent]]), workspaceRegistry: registry, get: name => services[name],
    agentPresets: { presetForSession: () => 'standard', composedPreset: () => 'standard' } }
  const dir = join(root, 'repo')
  await mkdir(dir)
  const env = { PATH: '/usr/bin:/bin', GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1', GIT_LITERAL_PATHSPECS: '1' }
  const git = (...args) => execFileSync('/usr/bin/git', ['-c', 'user.name=Fixture', '-c', 'user.email=fixture@example.invalid',
    '-c', 'core.hooksPath=/dev/null', ...args], { cwd: dir, encoding: 'utf8', env }).trim()
  const name = ':(glob)* 文.txt', file = join(dir, name)
  const compare = (path = file, signal) => gitComparison(host, 's', path, signal)
  const base = '0\r\n1\r\n2\r\n3\r\n旧\r\n5\r\n6\r\n7\r\n8\r\n9\r\n'
  const staged = base.replace('旧', '已暂存'), work = staged + '未暂存'
  await writeFile(file, base)
  assert.equal(await compare(), null)
  assert.deepEqual(await readdir(dir), [name])
  git('init', '-q')
  git('add', '--', name)
  git('commit', '-qm', 'base')
  const head = git('rev-parse', 'HEAD'), oldBlob = git('hash-object', '--', name)
  assert.equal(await compare(), null)
  await writeFile(file, staged)
  git('add', '--', name)
  await writeFile(file, work)
  const index = join(dir, '.git/index')
  const before = await stat(index)
  await writeFile(join(dir, '.gitattributes'), '*.txt filter=probe diff=probe\n')
  for (const key of ['filter.probe.clean', 'filter.probe.smudge', 'diff.probe.textconv', 'diff.external', 'core.fsmonitor']) {
    git('config', key, `touch '${root}/ran'; false`)
  }
  const result = await compare()
  assert.ok(result)
  assert.equal(result.head, head)
  assert.equal(result.oldBlob, oldBlob)
  assert.equal(result.workHash, digest(work))
  assert.equal(result.baseHash, digest(base))
  assert.match(result.patch, /^@@ -2,9 \+2,10 @@/)
  assert.match(result.patch, /-旧\r\n\+已暂存\r\n/)
  assert.ok(result.patch.includes('+未暂存'))
  assert.equal(result.patch.includes(root), false)
  // Exercise the owner RPC and the actual native Connection/Cordis path,
  // not just an invocation of the provider with a hand-built context.
  const native = await nativeServices()
  const hostUI = await fixture(t, undefined, native.native)
  hostUI.live.set('s', agent)
  Object.assign(hostUI.ctx.workspaceRegistry, registry)
  Object.assign(hostUI.ctx.agentPresets, host.agentPresets)
  for (const [key, value] of Object.entries(services)) hostUI.ctx.provide(key, value)
  const diff = await hostUI.git('s', file)
  assert.deepEqual(diff, result)
  const selection = { text: '旧', view: 'source', start: 8, end: 9, extent: 20, prefix: '0\n1\n2\n3\n', suffix: '\n5\n6\n7\n8\n9\n' }
  const view = { text: work.replace(/\r\n/g, '\n'), view: 'source', eof: true }
  const position = await gitLocation(view, work, selection, diff)
  assert.equal(view.text.slice(position.start, position.end), '已暂存')
  assert.deepEqual(hostUI.disk.grants, {})
  native.guest()
  await assert.rejects(hostUI.git('s', file))
  assert.equal((await stat(index)).mtimeMs, before.mtimeMs)
  assert.deepEqual(await readdir(root), ['repo'])
  assert.equal(await compare(file, AbortSignal.abort()), null)
  const other = join(dir, 'other.txt')
  await writeFile(other, work)
  assert.equal(await compare(other), null)
  const foreign = join(root, 'foreign')
  await mkdir(foreign)
  await symlink(join(dir, '.git'), join(foreign, '.git'))
  await writeFile(join(foreign, name), work)
  assert.equal(await compare(join(foreign, name)), null)
  const outside = join(root, 'unrelated')
  await mkdir(outside)
  services.sandboxPolicy.resolve = () => ({ workspaceRoot: outside })
  registry.list = () => [{ path: outside, sessionIds: ['s'] }]
  assert.equal(await compare(), null)
  services.sandboxPolicy.resolve = () => ({ workspaceRoot: root })
  registry.list = () => [{ path: root, sessionIds: ['s'] }]
  await symlink(file, join(root, 'link'))
  assert.equal(await compare(join(root, 'link')), null)
  registry.archivedSessionIds.push('s')
  assert.equal(await compare(), null)
  registry.archivedSessionIds.pop()
  session.header.origin = {}
  assert.equal(await compare(), null)
  delete session.header.origin
  host.agentPresets.composedPreset = host.agentPresets.presetForSession = () => 'margin-review'
  assert.equal(await compare(), null)
  host.agentPresets.composedPreset = host.agentPresets.presetForSession = () => 'standard'
  services.workingDirectory.host = () => ({ id: 'remote' })
  assert.equal(await compare(), null)
  services.workingDirectory.host = () => undefined
  const read = workspaceFiles.readBytes
  workspaceFiles.readBytes = () => { throw Error('denied') }
  assert.equal(await compare(), null)
  workspaceFiles.readBytes = async (...args) => {
    const preview = await read.call(workspaceFiles, ...args)
    preview.data.fill(65)
    return preview
  }
  assert.equal(await compare(), null)
  workspaceFiles.readBytes = read
  await writeFile(file, '')
  assert.match((await compare()).patch, /^@@ -1,10 \+0,0 @@/)
  for (const data of ['a\0b', Buffer.from([0xff]), 'x'.repeat(2 ** 20 + 1)]) {
    await writeFile(file, data)
    assert.equal(await compare(), null)
  }
})
