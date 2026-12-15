// Include only dependencies that contribute bytes to the distributed browser
// bundle. React is supplied by DSH. Account for scoped and nested packages.
import { readFile, readdir } from 'node:fs/promises'

const preamble = '# Third-party notices\n\nThe distributed browser component contains code from the following packages. React and React DOM are supplied by DSH and are not redistributed here.'

export async function notices({ outputs }) {
  const roots = new Set()
  for (const { inputs } of Object.values(outputs)) {
    for (const [file, { bytesInOutput }] of Object.entries(inputs)) {
      const root = file.replaceAll('\\', '/').match(/^(.*\bnode_modules\/(?:@[^/]+\/)?[^/]+)\//)?.[1]
      if (bytesInOutput && root) roots.add(root)
    }
  }
  const sections = new Map()
  for (const root of roots) {
    const { name, version, license } = JSON.parse(await readFile(`${root}/package.json`, 'utf8'))
    const files = (await readdir(root)).filter(f => /^licen[cs]e(?:-mit)?(?:\.(?:md|txt))?$/i.test(f))
    if (!['MIT', 'BSD-2-Clause'].includes(license) || files.length !== 1) {
      throw Error(`Check the license and attribution requirements of ${root} before bundling it.`)
    }
    const text = (await readFile(`${root}/${files[0]}`, 'utf8')).trim().replaceAll('\r\n', '\n')
    const title = `## ${name} ${version} (${license})`
    if (!text || (sections.has(title) && sections.get(title) !== text)) {
      throw Error(`Missing or inconsistent license: ${root}`)
    }
    sections.set(title, text)
  }
  if (!sections.size) throw Error('No third-party browser inputs were found')
  const lines = [preamble]
  for (const title of [...sections.keys()].sort()) {
    lines.push('', title, '', '```text', sections.get(title), '```')
  }
  return lines.join('\n') + '\n'
}
