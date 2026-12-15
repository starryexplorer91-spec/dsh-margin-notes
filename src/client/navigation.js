import { noteError } from './errors.js'
import { uuid } from './records.js'

// The Client module table does not export workspace-path. Use its session file
// grammar, not a URL constructor (which rewrites slash and dot segments).
const segment = value => encodeURIComponent(value).replace(/%3A/gi, ':')
const prefix = id => `dsh-resource://file/session/${segment(id)}/`

export function fileAddress(sessionId, source) {
  const path = source?.path
  if (!sessionId || source?.kind !== 'file' || typeof path !== 'string' || path !== source.key ||
    !/^(?:\/|[a-z]:[\\/]|\\\\)/i.test(path) || path.includes('\0')) return
  // A backslash is a legal POSIX filename character, but would become a
  // separator in the resource grammar. Do not redirect such a path.
  if (path.startsWith('/') && path.includes('\\')) return
  const parts = path.replace(/\\/g, '/').split('/')
  if (!parts.at(-1) || parts.some(p => p === '.' || p === '..')) return
  return prefix(sessionId) + parts.map(segment).join('/')
}

// Only a user gesture opens a file. Never borrow the reviewer’s session,
// put the quotation in a URI, or resolve a target by basename or line number.
export function createDocumentNavigation(ctx, app) {
  const sidebar = ctx.sidebarRight
  const positions = new Map()
  let checking, pending, timer, disposed = false
  function clear() {
    clearTimeout(timer)
    pending = undefined
  }
  function cancel(panel) {
    if (!checking || checking.panel !== panel) return false
    checking.controller.abort()
    checking = undefined
    return true
  }
  const off = sidebar.mounted.subscribe(() => {
    cancel(checking?.panel)
    clear()
  })
  function active(request) {
    if (disposed || !request || sidebar.mounted.getSnapshot() !== request.sessionId) return false
    const tab = sidebar.active()
    return tab?.id === request.tabId && tab.contentId === request.address &&
      (!request.target || sidebar.isTargetCurrent(request.target))
  }

  async function open(panel, home, item, locate) {
    const { sessionId } = panel
    const { source, id } = item
    const failed = () => noteError('fileUnavailable')
    if (disposed || app.panel() !== panel) return
    const absolute = fileAddress(sessionId, source)
    if (!absolute || sidebar.mounted.getSnapshot() !== sessionId) throw failed()
    cancel(checking?.panel)
    clear()
    const controller = new AbortController()
    checking = { panel, controller }
    const current = () => checking?.controller === controller && app.panel() === panel &&
      sidebar.mounted.getSnapshot() === sessionId
    const timeout = setTimeout(() => controller.abort(), 10000)
    try {
      // Read the original thread, not its truncated inbox summary. This also
      // primes the annotation cache before a newly mounted reader paints.
      const row = await app.change(source)
      if (!current()) return
      if (!row.threads.some(th => th.id === id)) throw noteError('unknown')
      let result
      try {
        result = await ctx.remote.workspaceFiles.stat(sessionId, source.path, controller.signal)
      } catch { if (!current()) return; throw failed() }
      if (!current()) return
      if (controller.signal.aborted || !result?.ok || result.value.absolutePath !== source.path) throw failed()

      // Keep a visible relative-address preview in its original tab. Otherwise
      // use the Host-verified absolute identity, with native deduplication.
      const visible = app.view(source, sessionId)?.address
      const address = visible?.startsWith(prefix(sessionId)) ? visible : absolute
      try {
        sidebar.openResource(address, { kind: 'text' })
      } catch { throw failed() }
      const tab = sidebar.active()
      if (!current()) return
      if (tab?.contentId !== address) throw failed()
      if (home) {
        const { filter, scrollTop, returnTo } = home
        positions.set(sessionId, { filter, scrollTop, ...(returnTo && { returnTo }) })
      }
      if (locate) {
        // Native captures include the tab lifetime and navigation revision.
        // A floating tab may not be the default docked command target.
        const target = sidebar.commandTarget(null)
        pending = { sessionId, tabId: tab.id, address, key: source.key, id,
          target: target?.tabId === tab.id ? target : undefined }
        timer = setTimeout(() => {
          if (!active(pending)) return clear()
          app.report(app.t('viewerHint'))
          timer = setTimeout(clear, 22000)
        }, 8000)
      }
      app.show(null)
    } finally {
      clearTimeout(timeout)
      if (checking?.controller === controller) checking = undefined
    }
  }

  return {
    open, cancel,
    takePosition(sessionId) {
      const saved = positions.get(sessionId)
      positions.delete(sessionId)
      return saved
    },
    // The viewer can arrive later than the tab, including after a metadata
    // request. Only the exact visible occurrence may consume this jump once.
    receive(sessionId, source, tab) {
      if (!pending || !tab.visible || tab.signal.aborted || pending.sessionId !== sessionId ||
        pending.tabId !== tab.id || pending.address !== tab.contentId || pending.key !== source.key) return
      const request = pending
      if (request.target && request.target.navigationRevision > tab.navigation.revision) return
      clear()
      if (!active(request) || tab.navigation.params?.line !== undefined) return
      return { id: request.id, nonce: uuid(), revision: tab.navigation.revision,
        missing: () => { if (active(request)) app.report(app.t('quoteChanged')) } }
    },
    dispose() {
      disposed = true
      off()
      cancel(checking?.panel)
      clear()
      positions.clear()
    },
  }
}
