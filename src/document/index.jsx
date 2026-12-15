import React, { useMemo, useSyncExternalStore } from 'react'
import { defaultLabel } from './labels.js'
import { Reader } from './Reader.jsx'
import './document.css'

const slot = 'sidebar.right.tab.document'
const viewers = [
  { view: 'markdown', extensions: ['md', 'markdown'] },
  { view: 'source', extensions: [
    'txt', 'text', 'log', 'rst', 'adoc', 'tex', 'org', 'diff', 'patch',
    'js', 'jsx', 'mjs', 'cjs', 'ts', 'tsx', 'mts', 'cts', 'vue', 'svelte', 'astro',
    'html', 'htm', 'css', 'sass', 'scss', 'less', 'xml', 'sql', 'graphql', 'gql',
    'py', 'pyi', 'rb', 'java', 'kt', 'kts', 'scala', 'c', 'h', 'cpp', 'cxx', 'cc',
    'hpp', 'cs', 'go', 'rs', 'swift', 'm', 'mm', 'php', 'lua', 'dart', 'r', 'pl',
    'sh', 'bash', 'zsh', 'fish', 'ps1', 'bat', 'cmd', 'gradle', 'cmake',
    'json', 'jsonc', 'json5', 'jsonl', 'yaml', 'yml', 'toml', 'ini', 'cfg', 'conf',
    'config', 'env', 'properties', 'gitignore', 'gitattributes', 'editorconfig',
  ] },
]

const noop = () => () => {}
const fallback = () => null

function Document({ host, view, ReviewSurface, app }) {
  useSyncExternalStore(app?.subscribeLanguage ?? noop, app?.language ?? fallback)
  const t = app?.t ?? defaultLabel
  const { sessionId, content, resourceAddress, useResource } = host
  // The resource address can be relative and session-scoped. Only the Host
  // knows the resolved file identity; never key notes by a guessed pathname.
  const path = useResource(resourceAddress).value?.absolutePath
  const source = useMemo(() => typeof path === 'string' && /^(?:\/|[a-z]:[\\/]|\\\\)/i.test(path)
    ? { kind: 'file', key: path, path, label: path.split(/[\\/]/).pop() }
    : null, [path])
  if (content.kind !== 'text') return null
  return (
    <div className="mn-doc" data-code-preview="">
      {source && typeof sessionId === 'string' && sessionId ? (
        <ReviewSurface key={source.key} host={host} source={source} sessionId={sessionId}>
          {controls => <Reader host={host} view={view} t={t} {...controls} />}
        </ReviewSurface>
      ) : <>
        <p className="mn-doc-note" role="status">{t('docReadOnly')}</p>
        <Reader host={host} view={view} t={t} />
      </>}
    </div>
  )
}

export function registerDocuments(ctx, ReviewSurface, app) {
  const t = app?.t ?? defaultLabel
  for (const { view, extensions } of viewers) {
    const id = 'dsh-margin-notes/' + view
    const source = view === 'source'
    ctx.effect(() => ctx.documentPreviews.register({
      id, extensions, priority: 'extension', loading: 'text-pages',
      title: () => t(source ? 'docSource' : 'docMarkdown'),
      sourceLines: source, wrap: source,
    }))
    ctx.effect(() => ctx.slots.inject(slot, () => ctx.slots.register(
      { name: slot, key: id },
      props => <Document host={props} view={view} ReviewSurface={ReviewSurface} app={app} />,
    )))
  }
}
