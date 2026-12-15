import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile, stat } from 'node:fs/promises'
import { dirname, relative, resolve } from 'node:path'
import { load } from 'js-yaml'
import MarkdownIt from 'markdown-it'
import { locales, readme } from '../scripts/release.mjs'

const text = file => readFile(file, 'utf8')
const project = 'starryexplorer91-spec/dsh-margin-notes'
const web = `https://github.com/${project}`
const report = `${web}/security/advisories/new`
const prefixes = [`${web}/blob/main/`, `https://raw.githubusercontent.com/${project}/main/`]

test('all local and repository documentation links resolve without contacting GitHub', async () => {
  const md = new MarkdownIt()
  const files = ['CHANGELOG.md', 'CODE_OF_CONDUCT.md', 'CONTRIBUTING.md', 'SECURITY.md', 'docs/releasing.md']
  for (const lang of locales) {
    const home = readme(lang)
    files.push(home, 'docs/' + home.replace('README', 'guide'))
    const source = await text(home)
    for (const link of ['LICENSE', 'NOTICE.md', 'CONTRIBUTING.md', 'CHANGELOG.md']) {
      assert.ok(source.includes(`${prefixes[0]}${link})`), `${home}: ${link}`)
    }
    assert.ok(source.includes(report), home)
  }
  for (const file of files) {
    const tokens = md.parse(await text(file), {})
    for (const token of tokens.flatMap(t => t.children ?? [])) {
      const url = token.attrGet('href') ?? token.attrGet('src')
      if (!url || url.startsWith('#')) continue
      const prefix = prefixes.find(p => url.startsWith(p))
      if (!prefix && url.startsWith('https://')) continue
      const path = decodeURIComponent(url.slice(prefix?.length ?? 0).split('#')[0])
      const target = resolve(prefix ? '.' : dirname(file), path)
      assert.ok(!relative('.', target).startsWith('..'), `${file}: ${url}`)
      assert.ok((await stat(target)).isFile(), `${file}: ${url}`)
    }
  }
})

test('GitHub issue forms and the private reporting route agree with the security policy', async () => {
  const template = name => text(`.github/ISSUE_TEMPLATE/${name}.yml`).then(load)
  const config = await template('config')
  assert.equal(config.contact_links[0].url, report)
  assert.ok((await text('SECURITY.md')).includes(report))
  for (const name of ['bug', 'feature']) {
    const form = await template(name)
    assert.ok(form.name && form.description && form.body[0].attributes.value.includes(report))
    const fields = form.body.filter(item => item.type !== 'markdown')
    assert.equal(new Set(fields.map(f => f.id)).size, fields.length)
    assert.ok(fields.some(f => f.validations?.required))
    assert.ok(fields.every(f => f.attributes.label && f.id))
  }
  const bots = load(await text('.github/dependabot.yml'))
  assert.deepEqual(bots.updates.map(group => group['package-ecosystem']).sort(), ['github-actions', 'npm'])
})

test('the browser fixture uses matching React and React DOM releases', async () => {
  const { devDependencies: deps } = JSON.parse(await text('package.json'))
  assert.equal(deps.react, deps['react-dom'])
})

test('CI pins actions and keeps write permissions out of pull request jobs', async () => {
  const ci = load(await text('.github/workflows/ci.yml'))
  assert.deepEqual(ci.permissions, { contents: 'read' })
  assert.ok(Object.hasOwn(ci.on, 'pull_request'))
  assert.ok(!Object.hasOwn(ci.on, 'pull_request_target'))
  for (const [name, job] of Object.entries(ci.jobs)) {
    if (name !== 'publish') assert.deepEqual(job.permissions ?? ci.permissions, ci.permissions, name)
    for (const step of job.steps) {
      if (!step.uses) continue
      assert.match(step.uses, /@[a-f0-9]{40}$/, step.uses)
      if (step.uses.startsWith('actions/checkout@')) {
        assert.notEqual(name, 'publish')
        assert.equal(step.with['persist-credentials'], false, name)
      }
    }
  }
  assert.ok(ci.jobs.publish.if.includes("github.event_name == 'push'"))
  assert.ok(ci.jobs.publish.if.includes("startsWith(github.ref, 'refs/tags/v')"))
})
