import assert from 'node:assert/strict'

export const locales = ['en', 'zh', 'ja', 'es', 'fr', 'de', 'pt', 'ru']
export const readme = id => id === 'en' ? 'README.md' : `README.${id}.md`

// Never derive this list from package.json: widening the npm files field must
// not silently send a developer’s local files to a public release.
export const expectedFiles = [
  'package.json', 'LICENSE', 'NOTICE.md', 'index.js', 'client.js', 'icon.svg', 'cordis.patch.yml',
  'src/session/guard.js',
  ...['index', 'bridge', 'git', 'records', 'store', 'tools'].map(name => `src/host/${name}.js`),
  ...locales.flatMap(id => [readme(id), `locale/${id}.json`]),
].sort()

export function checkArchive(pkg, files, tag) {
  assert.equal(pkg.name, 'dsh-margin-notes')
  assert.equal(pkg.license, '0BSD')
  assert.equal(pkg.private, true, 'Do not publish to the npm registry')
  assert.match(pkg.version, /^(?:0|[1-9]\d*)(?:\.(?:0|[1-9]\d*)){2}$/)
  if (tag !== undefined) assert.equal(tag, `v${pkg.version}`, 'Tag and package version differ')
  assert.deepEqual([...files].sort(), expectedFiles, 'Unreviewed or missing release files')
  return `${pkg.name}-${pkg.version}.tgz`
}
