import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { checkArchive, expectedFiles } from '../scripts/release.mjs'
import { notices } from '../scripts/notices.mjs'

const pkg = JSON.parse(await readFile('package.json', 'utf8'))

test('release metadata agrees with the lock and only an exact stable version tag is accepted', async () => {
  const lock = JSON.parse(await readFile('package-lock.json', 'utf8'))
  for (const key of ['name', 'version', 'license', 'devDependencies']) {
    assert.deepEqual(lock.packages[''][key], pkg[key])
  }
  assert.equal(lock.version, pkg.version)
  const version = `v${pkg.version}`
  assert.equal(checkArchive(pkg, expectedFiles, version), `${pkg.name}-${pkg.version}.tgz`)
  for (const tag of [pkg.version, 'v99.99.99', version + '-rc.1', version + '/test', '']) {
    assert.throws(() => checkArchive(pkg, expectedFiles, tag), /Tag and package version/)
  }
  assert.throws(() => checkArchive({ ...pkg, version: '1.0.1-rc.1' }, expectedFiles))
})

test('packaging fails closed on missing licenses, locale data, duplicate files and accidental inclusions', () => {
  for (const file of ['LICENSE', 'NOTICE.md', 'locale/en.json', 'src/session/guard.js']) {
    assert.throws(() => checkArchive(pkg, expectedFiles.filter(f => f !== file)), /missing release files/)
  }
  for (const extra of ['.env', '.cache/notes.json', 'src/host/index.js', '../local']) {
    assert.throws(() => checkArchive(pkg, [...expectedFiles, extra]), /Unreviewed/)
  }
  assert.throws(() => checkArchive({ ...pkg, private: false }, expectedFiles))
})

test('attributions follow bundled bytes, not the set of tools installed for development', async () => {
  const inputs = {
    'node_modules/jsdom/lib/api.js': { bytesInOutput: 0 },
    'node_modules/mdurl/index.mjs': { bytesInOutput: 10 },
    'node_modules/mdurl/lib/format.mjs': { bytesInOutput: 25 },
    'src/client/index.jsx': { bytesInOutput: 10 },
  }
  const text = await notices({ outputs: { 'client.js': { inputs } } })
  assert.equal(text.match(/^## mdurl /gm)?.length, 1)
  assert.doesNotMatch(text, /jsdom/)
  assert.ok(text.includes((await readFile('node_modules/mdurl/LICENSE', 'utf8')).trim()))
  await assert.rejects(notices({ outputs: {} }), /No third-party/)
})
