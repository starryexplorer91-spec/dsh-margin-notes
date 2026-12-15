import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { checkArchive } from './release.mjs'

const dir = await mkdtemp(join(tmpdir(), 'margin-notes-pack-'))
try {
  const tag = process.env.GITHUB_REF_TYPE === 'tag' ? process.env.GITHUB_REF_NAME : undefined
  const pkg = JSON.parse(await readFile('package.json', 'utf8'))
  const npm = process.env.npm_execpath
  assert.ok(npm, 'Use npm run pack:check or npm run dist')
  const [result] = JSON.parse(execFileSync(process.execPath, [
    npm, 'pack', '--ignore-scripts', '--offline', '--json', '--pack-destination', dir,
  ], { encoding: 'utf8', timeout: 60000 }))
  const name = checkArchive(pkg, result.files.map(f => f.path), tag)
  assert.equal(result.filename, name)
  const tarball = join(dir, name)
  const contents = execFileSync('tar', ['-tzf', tarball], { encoding: 'utf8' })
  const paths = contents.trimEnd().split(/\r?\n/).map(file => {
    assert.ok(file.startsWith('package/'), 'Invalid tar root')
    return file.slice('package/'.length)
  })
  checkArchive(pkg, paths, tag)
  execFileSync('tar', ['-xzf', tarball, '-C', dir])
  const root = join(dir, 'package')
  for (const file of paths) {
    const packed = await readFile(join(root, file))
    if (file === 'package.json') assert.deepEqual(JSON.parse(packed.toString()), pkg)
    else assert.ok(packed.equals(await readFile(file)), `Archive differs: ${file}`)
  }
  execFileSync(process.execPath, ['--check', join(root, 'client.js')])
  execFileSync(process.execPath, ['--test', 'test/*.test.mjs'], {
    env: { ...process.env, DSH_NOTE_BUNDLE: root }, stdio: 'inherit', timeout: 120000,
  })
  const hash = createHash('sha256').update(await readFile(tarball)).digest('hex')
  console.log(`Verified ${paths.length} files: ${hash}  ${name}`)
  if (process.argv.includes('--dist')) {
    await mkdir('dist', { recursive: true })
    await copyFile(tarball, join('dist', name))
    await writeFile('dist/SHA256SUMS', `${hash}  ${name}\n`)
  }
} finally {
  await rm(dir, { recursive: true, force: true, maxRetries: 3 })
}
