import { createHash } from 'node:crypto'
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path'

const maxBytes = 1024 * 1024
const oid = /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/
const regular = /^100(?:644|755)$/
// Binary and control bytes are the input we explicitly need to reject.
// oxlint-disable-next-line no-control-regex
const nonText = /[\x00-\x08\x0b\x0e-\x1f]|\r(?!\n)/
const hash = text => createHash('sha256').update(text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')).digest('hex')

function scope(ctx, sessionId, agent) {
  const session = ctx.get('sessions').get(sessionId)
  if (!agent || agent.id !== sessionId || ctx.agents.get(sessionId) !== agent ||
      !session || session !== agent.session || session.id !== sessionId || session.header.id !== sessionId ||
      !Number.isSafeInteger(session.header.createdAt) || session.header.createdAt < 0 ||
      session.header.origin !== undefined || session.header.agentPreset === 'margin-review' ||
      ctx.workspaceRegistry.archivedSessionIds.includes(sessionId) || ctx.get('workingDirectory').host(session)) return
  const preset = ctx.agentPresets.presetForSession(session)
  if (!preset || preset === 'margin-review' || preset !== ctx.agentPresets.composedPreset(agent.ctx)) return
  const { workspaceRoot } = ctx.get('sandboxPolicy').resolve({ session })
  return ctx.workspaceRegistry.list().find(w => w.path === workspaceRoot && w.sessionIds.includes(sessionId))?.path
}

// No discovery above the authorized workspace, through links or via gitfiles
// pointing at a different checkout. Reject ambiguous metadata rather than fall
// back to a containing repository.
async function repository(fs, root, path, signal) {
  if (!root || !isAbsolute(path) || path.length > 4096 || resolve(path) !== path ||
      !path.startsWith(root + sep) || relative(root, path).split(sep).some(s => /^\.git$/i.test(s)) ||
      fs.processPathFromHostPath(path) !== path) return
  const parent = await fs.resolve(root, { signal })
  const file = await fs.resolve(path, { signal })
  if (!fs.contains(parent, file) || fs.processPath(parent) !== root || fs.processPath(file) !== path) return
  const entry = name => fs.lstat(name, {}, signal)
  for (let dir = dirname(path); ; dir = dirname(dir)) {
    signal.throwIfAborted()
    const git = join(dir, '.git')
    const meta = await entry(git)
    if (meta) {
      if (meta.type !== 'directory') return
      for (const name of ['HEAD', 'config', 'index', 'refs', 'objects', 'objects/info', 'objects/pack', 'packed-refs']) {
        if ((await entry(join(git, name)))?.type === 'symlink') return
      }
      if (await entry(join(git, 'commondir')) || await entry(join(git, 'objects/info/alternates'))) return
      return dir
    }
    if (dir === root) return
  }
}

// The subprocess provider merges its parent environment. Remove ambient Git
// overrides (including trace destinations, repository and config injection).
function environment() {
  const clean = Object.fromEntries(Object.keys(process.env).filter(k => /^GIT_/i.test(k)).map(k => [k, undefined]))
  return { ...clean, PATH: '/usr/bin:/bin', LC_ALL: 'C', GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_ATTR_NOSYSTEM: '1', GIT_OPTIONAL_LOCKS: '0', GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: '',
    GIT_TERMINAL_PROMPT: '0', GIT_NO_REPLACE_OBJECTS: '1', GIT_LITERAL_PATHSPECS: '1' }
}

function commands(runtime, dir, signal) {
  const env = environment()
  return async (args, stdin, max = 8192) => {
    signal.throwIfAborted()
    const diff = stdin !== undefined
    const child = runtime.spawn({
      argv: ['/usr/bin/git', '--no-pager', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null',
        '-c', 'core.attributesFile=/dev/null', '-c', 'core.untrackedCache=false', '-c', 'maintenance.auto=false', ...args],
      cwd: diff ? '/' : dir, signal, graceMs: 100,
      env: diff ? { ...env, GIT_DIR: '/dev/null' } : { ...env, GIT_DIR: join(dir, '.git'), GIT_WORK_TREE: dir },
      stdio: { stdin: diff ? { data: stdin } : 'ignore', stdout: { maxBytes: max }, stderr: { maxBytes: 1024 } },
    })
    const result = await child.done
    signal.throwIfAborted()
    const { text, lossy } = child.collected.stdout.readFrom(0)
    if (lossy || result.exitCode !== (diff ? 1 : 0) || child.collected.stderr.readFrom(0).nextOffset) throw Error()
    return text
  }
}

// no-index reopens the file. In addition to checking the preview's version,
// only release added/context lines matching the authorized bytes at that line.
function checkedPatch(diff, work) {
  const start = diff.indexOf('\n@@ -')
  if (start < 0) return
  const patch = diff.slice(start + 1)
  const lines = work.split('\n')
  let next
  for (const line of patch.split('\n')) {
    if (line.startsWith('@@ ')) {
      const range = /^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line)
      if (!range) return
      next = Number(range[1]) - 1
    } else if (line.startsWith('+') || line.startsWith(' ')) {
      if (lines[next++] !== line.slice(1)) return
    }
  }
  return patch
}

// Only plumbing touches the repository. Never run a worktree diff (even with
// --no-textconv it can invoke clean filters). no-index runs outside it, with
// HEAD on stdin; no blob, index or temporary file is created.
async function compare(ctx, sessionId, path, signal) {
  const agent = ctx.agents.get(sessionId)
  const root = scope(ctx, sessionId, agent)
  const fs = ctx.get('fs'), files = ctx.get('workspaceFiles'), runtime = ctx.get('subprocess')
  if (!root || process.platform === 'win32' || runtime.constructor.name !== 'LocalSubprocessRuntime') return null
  const dir = await repository(fs, root, path, signal)
  if (!dir) return null
  // The macOS developer-tools stub opens an installer when called directly.
  // Match DSH’s availability probe; never prompt or attempt an installation.
  if (process.platform === 'darwin') {
    const probe = runtime.spawn({
      argv: ['/usr/bin/xcode-select', '-p'], cwd: '/', signal, graceMs: 100,
      stdio: { stdin: 'ignore', stdout: { maxBytes: 4096 }, stderr: { maxBytes: 1024 } },
    })
    if ((await probe.done).exitCode !== 0) return null
  }
  const where = { sessionId, workspaceRoot: root }
  const stat = await files.stat(where, path, signal)
  if (stat.absolutePath !== path || !(stat.bytes >= 0 && stat.bytes <= maxBytes)) return null
  const git = commands(runtime, dir, signal)
  const name = relative(dir, path)
  const index = await git(['ls-files', '--stage', '-z', '--', name])
  const [mode, id] = index.split(' ')
  if (!regular.test(mode) || !oid.test(id) || index !== `${mode} ${id} 0\t${name}\0`) return null
  const head = (await git(['rev-parse', '--verify', 'HEAD^{commit}'])).trim()
  if (!oid.test(head)) return null
  const tree = await git(['ls-tree', '-lz', head, '--', name])
  const match = /^(100644|100755) blob ([a-f0-9]+) +(\d+)\t/.exec(tree)
  if (!match || !oid.test(match[2]) || +match[3] > maxBytes || tree.slice(match[0].length) !== name + '\0') return null
  const oldBlob = match[2]
  const base = await git(['cat-file', 'blob', oldBlob], undefined, maxBytes)
  // Verify the exact bytes, including invalid UTF-8 that a collector might
  // replace while decoding. This also rejects corrupt or substituted blobs.
  const object = createHash(oldBlob.length === 40 ? 'sha1' : 'sha256')
  if (object.update(`blob ${match[3]}\0`).update(base).digest('hex') !== oldBlob) return null
  const preview = await files.readBytes(where, path, {}, signal)
  if (preview.absolutePath !== path || preview.version !== stat.version || preview.data.length !== stat.bytes) return null
  const work = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(preview.data)
  if (base === work || nonText.test(base) || nonText.test(work)) return null
  const diff = await git(['diff', '--no-index', '--no-color', '--no-ext-diff', '--no-textconv', '-U3', '--', '-', path], base, maxBytes)
  const patch = checkedPatch(diff, work)
  const after = await files.stat(where, path, signal)
  if (!patch || after.version !== stat.version || after.absolutePath !== path || scope(ctx, sessionId, agent) !== root) return null
  signal.throwIfAborted()
  return { head, oldBlob, patch, workHash: hash(work), baseHash: hash(base) }
}

export async function gitComparison(ctx, sessionId, absolutePath, signal) {
  try {
    const timeout = AbortSignal.timeout(5000)
    return await compare(ctx, sessionId, absolutePath, signal ? AbortSignal.any([signal, timeout]) : timeout)
  } catch {
    return null
  }
}
