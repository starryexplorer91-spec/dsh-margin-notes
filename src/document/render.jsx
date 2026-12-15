import React, { memo } from 'react'
import MarkdownIt from 'markdown-it'
import { BLOCK, separator } from './text.js'

const md = new MarkdownIt({ html: false, linkify: false, typographer: false })
const blocks = new Set(['p', 'blockquote', 'ul', 'ol', 'li', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'table', 'thead', 'tbody', 'tr', 'th', 'td', 'strong', 'em', 's', 'a'])

// Treat the parsed file as data. Never mount HTML, attributes supplied by a
// document, or embedded resources. Web links require an explicit user click.
function attributes(token) {
  if (token.tag === 'a') {
    const href = token.attrGet('href')
    if (/^https?:\/\//i.test(href)) {
      return { href, target: '_blank', rel: 'noopener noreferrer', draggable: false }
    }
  }
  if (token.tag === 'ol' && token.attrGet('start')) return { start: Number(token.attrGet('start')) }
  return {}
}

// Markdown-it emits balanced open/close tokens. Rendering the small allowed
// vocabulary ourselves avoids inter-tag whitespace and unselected UI strings
// leaking into Range text. Both kinds of source breaks stay selectable LFs.
function markdown(text) {
  const output = []
  const stack = [{ children: output }]
  let key = 0
  function append(tokens) {
    for (const t of tokens) {
      const children = stack.at(-1).children
      if (t.hidden) continue // paragraph wrappers inside tight lists
      if (t.type === 'inline') append(t.children)
      else if (t.type === 'text') children.push(t.content)
      else if (t.type === 'hardbreak' || t.type === 'softbreak') children.push('\n')
      else if (t.type === 'code_inline') children.push(<code key={++key}>{t.content}</code>)
      else if (t.type === 'fence' || t.type === 'code_block') {
        children.push(<pre key={++key}><code>{t.content.replace(/\n$/, '')}</code></pre>)
      } else if (t.type === 'hr') children.push(<hr key={++key} />)
      else if (t.type === 'image') {
        const alt = md.renderer.renderInlineAsText(t.children, md.options, {})
        if (alt) children.push(<span key={++key} className="mn-doc-alt">{alt}</span>)
      } else if (blocks.has(t.tag) && t.nesting === 1) {
        stack.push({ token: t, children: [] })
      } else if (blocks.has(t.tag) && t.nesting === -1) {
        const frame = stack.pop()
        stack.at(-1).children.push(React.createElement(frame.token.tag,
          { key: ++key, ...attributes(frame.token) }, frame.children))
      }
    }
  }
  // Keep YAML front matter intact instead of turning its last line into an H2.
  const front = /^---[ \t]*\n(?:[^\n]*\n)*?(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(text)
  if (front) output.push(<pre key="front">{front[0].trimEnd()}</pre>)
  append(md.parse(text.slice(front?.[0].length ?? 0), {}))
  return output
}

// Read the exact same safe render tree without mounting a second document.
// Source line numbers are not offsets in the Markdown preview.
const isBlock = new Set(BLOCK.split(','))
export function markdownText(text) {
  const out = [], root = {}
  let previous
  function visit(node, parent, block) {
    if (Array.isArray(node)) { for (const child of node) visit(child, parent, block) }
    else if (typeof node === 'string') {
      if (!node.length) return
      out.push(separator(previous, block), node)
      previous = block
    } else if (node?.props) {
      const here = isBlock.has(node.type) ? { localName: node.type, parentNode: parent } : block
      visit(node.props.children, node, here)
    }
  }
  visit(markdown(text), null, root)
  return out.join('')
}

export const Page = memo(function Page({ text, view }) {
  const source = text.replace(/\r\n?/g, '\n')
  if (view === 'markdown') return markdown(source)
  // Keep the LF in the text node. Inline rows preserve copy, and expose the
  // same line targets as DSH's own plain viewer (including wrapped rows).
  const lines = source.split('\n')
  const lineWidth = Math.max(2, String(lines.length).length) + 'ch'
  return <pre className="mn-doc-lines" style={{ '--mn-doc-line-width': lineWidth }}>{lines.map((line, index) => (
    <span key={index} data-textpreview-line={index + 1}>
      {index + 1 === lines.length ? line : line + '\n'}
    </span>
  ))}</pre>
})
