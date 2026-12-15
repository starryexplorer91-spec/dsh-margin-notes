import { build } from 'esbuild'
import { readFile, writeFile } from 'node:fs/promises'
import { notices } from './notices.mjs'

// DSH loads script factories lazily. Only the shell's React may own hooks.
const result = await build({
  entryPoints: ['src/client/index.jsx'], bundle: true, platform: 'browser',
  external: ['react', 'react-dom'], format: 'cjs', target: ['es2022'],
  metafile: true, minify: true, legalComments: 'inline', write: false, outfile: 'client.js',
  define: { 'process.env.NODE_ENV': '"production"' },
})
const part = ext => result.outputFiles.find(o => o.path.endsWith(ext))?.text
const source = part('.js'), css = part('.css')
if (!source || !css || css.includes('@import')) throw Error('Incomplete client build')
const artifact = 'window.__ModuleLoader__.load({id:"dsh-margin-notes",factory(require){\n' +
  'const module={exports:{}},exports=module.exports,MARGIN_CSS=' + JSON.stringify(css) + ';\n' +
  source + '\nreturn module.exports;\n}});\n'
const files = { 'client.js': artifact, 'NOTICE.md': await notices(result.metafile) }
for (const [path, content] of Object.entries(files)) {
  if (!process.argv.includes('--check')) await writeFile(path, content)
  else if (await readFile(path, 'utf8') !== content) {
    throw Error(`${path} is stale. Run npm run build and commit both generated files.`)
  }
}
console.log('dsh-margin-notes: client.js ' + Buffer.byteLength(artifact) + ' bytes')
