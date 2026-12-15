// Host entry. Mount ONLY as a child of the margin-review preset.
export const inject = ['tools']
const names = ['annotation_list', 'annotation_read', 'annotation_checkpoint', 'annotation_reply']

export function apply(ctx) {
  // Start closed even when the global tools load later. restrict also rejects an
  // accidental unscoped install before a global guard could affect other Agents.
  let unlock = ctx.tools.restrict({ allow: [] })
  let host
  ctx.tools.guard(({ agent, name, definition }) => {
    if (agent && names.includes(name) && host?.owns(definition) === true &&
        definition === ctx.tools.get(name, agent)) return
    return '临时评审只能调用已验证的批注工具。'
  })
  // A restriction masks bindings, not the PTC program itself. Select a
  // native root here even under a deployment-wide PTC root. Only the
  // registrations supplied by setRoot are accepted, never private additions.
  let entries
  function visible(agent) {
    if (!agent || !host || !entries) return []
    const all = entries.getAll(agent)
    // A repeated name, a shadow or an extra definition closes the entire set.
    return all.length === names.length && names.every(name =>
      all.some(tool => tool.name === name && host.owns(tool))) ? all : []
  }
  ctx.tools.setRoot({
    register() { throw Error('临时评审不允许添加工具。') },
    include(source) {
      if (entries) throw Error('临时评审不允许额外的工具来源。')
      entries = source
      return () => { entries = undefined }
    },
    get: (name, agent) => visible(agent).find(tool => tool.name === name),
    getAll: visible,
  })
  ctx.inject(['marginNotesHost'], child => {
    const owner = child.marginNotesHost
    if (!names.every(name => owner.owns(owner.get(name)) === true)) return
    if (unlock) {
      // Own this restriction on the preset, not the shorter-lived Host binding.
      // Even on hot unload no newly registered shell or file tools become visible.
      ctx.tools.restrict({ allow: names })
      unlock()
      unlock = undefined
    }
    host = owner
    return () => { host = undefined }
  })
}
