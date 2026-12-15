import { randomUUID } from 'node:crypto'
import { gitComparison } from './git.js'
import { allowed, check, digest, expiresIn, fields, id, partSize, ReviewError, reviewOf } from './records.js'
import { definitions, progressOf, run } from './tools.js'

const reviewPreset = 'margin-review'
const unavailable = () => new ReviewError('storage', '无法核实评审数据，请检查批注服务。')
const active = grant => !grant.revoked && Date.now() < grant.createdAt + expiresIn

// Every browser admitted to this Connection as owner represents the same DSH
// Home. Neither callers nor model arguments can choose a different principal.
export function createStore(ctx, domain) {
  const profiles = domain.table('profiles')
  const grants = domain.table('grants')
  const activity = domain.table('activity')
  const tools = definitions(execute)
  const byName = new Map(tools.map(tool => [tool.name, tool]))
  // An included source is queried afresh for both native entries and PTC
  // bindings. Derive membership from the durable fence on every lookup, so
  // cold starts, agent replacement, archive and expiry need no cached grants.
  const registry = {
    owns: definition => tools.includes(definition),
    get: (name, agent) => byName.has(name) && offered(agent) ? byName.get(name) : undefined,
    getAll: agent => offered(agent) ? tools.slice() : [],
  }
  let probing
  const budgets = new WeakMap()
  let closed = false
  const lifetime = new AbortController()
  let comparisons = 0
  let tail = Promise.resolve()

  // In addition to storageDomain's durable write chain, serialize reads and
  // grant checks with mutations: stale replies must never restore a revocation.
  function transact(fn) {
    const job = tail.then(() => {
      allowed(!closed)
      return fn()
    })
    tail = job.catch(() => {})
    return job
  }

  async function close() {
    closed = true
    lifetime.abort()
    await tail
    await domain.close()
  }

  function inspectHeader(sessionId, header) {
    allowed(header?.id === sessionId && Number.isSafeInteger(header.createdAt) && header.createdAt >= 0 &&
      header.origin === undefined && !ctx.workspaceRegistry.archivedSessionIds.includes(sessionId))
    return header.createdAt
  }

  function identity(agent, requested) {
    allowed(agent && ctx.agents.get(agent.id) === agent && agent.session.id === agent.id)
    const sessionCreatedAt = inspectHeader(agent.id, agent.session.header)
    const recorded = ctx.agentPresets.presetForSession(agent.session)
    const mounted = ctx.agentPresets.composedPreset(agent.ctx)
    const restricted = requested || recorded === reviewPreset || mounted === reviewPreset
    if (restricted) {
      const revisions = ctx.agentPresets.inspectCompositions(agent.ctx)
      const revision = revisions[0]
      const modules = revision?.modules.map(m => m.moduleName)
      check(recorded === reviewPreset && mounted === reviewPreset &&
        revisions.length === 1 && revision.id === reviewPreset && revision.leakedServices.length === 0 &&
        modules.length === 2 && modules.includes('dsh-margin-notes/guard') &&
        modules.includes('@deepseek-ai/dsh-persona'),
      '无法确认临时评审的工具隔离，未授权。', 'restricted')
    }
    return { sessionCreatedAt, restricted }
  }

  function verifyTools(agent, restricted) {
    const visible = ctx.tools.getAll(agent)
    // PTC does not expose bindings via ctx.tools. Its pipeline resolves our
    // included definitions and supplies the exact one in exec.definition.
    // A reviewer must instead have the scoped, annotation-only native root.
    if (!restricted && visible.length === 1 && visible[0].name === 'run_code') return
    check(!restricted || visible.length === tools.length,
      '无法确认临时评审的工具隔离，未授权。', 'restricted')
    check(tools.every(t => visible.includes(t)), '此会话不能使用完整的批注工具。', 'tools')
  }

  function liveTarget(agent, requested) {
    const target = identity(agent, requested)
    // Synchronous visibility probe before the first grant. A probe never
    // authorizes execution: execute() requires a committed matching grant.
    probing = agent
    try { verifyTools(agent, target.restricted) } finally { probing = undefined }
    return target
  }

  async function target(sessionId, restricted, signal) {
    const live = ctx.agents.get(sessionId)
    if (live) return liveTarget(live, restricted)
    // Never resume a Session or open its log. A cold ordinary target is bound
    // to immutable header identity and checked anew when its agent is active.
    check(!restricted, '临时评审未就绪，请重新确认接收者。', 'restricted')
    const snapshot = await ctx.sessionPersistence.stat(sessionId, { signal })
    const current = ctx.agents.get(sessionId)
    if (current) return liveTarget(current, restricted)
    const sessionCreatedAt = inspectHeader(sessionId, snapshot?.header)
    allowed(snapshot.header.agentPreset !== reviewPreset)
    return { sessionCreatedAt, restricted: false }
  }

  function forAgent(agent, matches) {
    allowed(agent && !closed)
    for (const [key, grant] of grants.entries()) {
      if (grant.sessionId !== agent.id || !active(grant) || !matches(grant)) continue
      const current = identity(agent, grant.restricted)
      if (current.sessionCreatedAt === grant.sessionCreatedAt && current.restricted === grant.restricted) {
        return { key, grant }
      }
    }
  }

  function offered(agent) {
    if (closed) return false
    // The unscoped catalog supplies the names for preset restrictions. Never
    // read ctx.tools here: a root cannot re-enter its included sources.
    if (agent === undefined || agent === probing) return true
    try { return !!forAgent(agent, () => true) } catch { return false }
  }

  function stateOf(key, grant) {
    const { sessionId, reviewId } = grant
    const state = activity.get(key)
    if (!state) return { sessionId, reviewId, reads: [], replies: [], checkpoints: [] }
    allowed(state.sessionId === sessionId && state.reviewId === reviewId)
    return state
  }

  async function revoke(key, grant) {
    // Commit the fence first. A retry (or next startup) can then finish cleanup.
    if (!grant.revoked) {
      const { review: _review, ...metadata } = grant
      await grants.put(key, { ...metadata, revoked: true })
    }
    if (activity.get(key)) await activity.delete(key)
  }

  async function initialize() {
    if (!profiles.get('owner')) await profiles.put('owner', { scope: randomUUID() })
    const used = new Set()
    for (const [key, grant] of grants.entries()) {
      allowed(key === digest(grant.reviewId))
      for (const itemId of grant.itemIds) {
        allowed(!used.has(itemId))
        used.add(itemId)
      }
      if (!active(grant)) {
        await revoke(key, grant)
        continue
      }
      const state = stateOf(key, grant)
      const sizes = new Map(grant.review.items.map(item => [item.itemId, Math.ceil(item.quote.length / partSize)]))
      allowed(state.reads.every(tag => {
        const [item, number] = tag.split('#')
        return Number(number) <= sizes.get(item)
      }) && state.replies.every(reply => sizes.has(reply.itemId)))
    }
    for (const [key, state] of activity.entries()) {
      allowed(key === digest(state.reviewId) && grants.get(key))
    }
  }

  async function submit(key, req, signal) {
    const { sessionId, reviewId } = req
    check(typeof req.restricted === 'boolean')
    const review = reviewOf(req)
    const { sessionCreatedAt, restricted } = await target(sessionId, req.restricted, signal)
    const existing = grants.get(key)
    if (existing) {
      allowed(active(existing) && existing.sessionId === sessionId && existing.sessionCreatedAt === sessionCreatedAt &&
        existing.restricted === restricted && JSON.stringify(existing.review) === JSON.stringify(review))
      return
    }
    const itemIds = review.items.map(i => i.itemId)
    const proposed = new Set(itemIds)
    for (const [priorKey, prior] of grants.entries()) {
      check(!prior.itemIds.some(item => proposed.has(item)), '评审项编号已被使用。', 'conflict')
      if (!prior.revoked && !active(prior)) await revoke(priorKey, prior)
    }
    signal.throwIfAborted()
    await grants.put(key, { sessionId, sessionCreatedAt, restricted, reviewId, itemIds,
      createdAt: Date.now(), revoked: false, review })
  }

  // This owner-only read must not block a revocation or an annotation tool
  // behind Git. It never uses a grant, and is not exposed as an Agent tool.
  async function git(req, signal) {
    fields(req, ['op', 'sessionId', 'path'])
    const sessionId = id(req.sessionId)
    check(typeof req.path === 'string' && req.path.length > 0 && req.path.length <= 4096 && !req.path.includes('\0'))
    allowed(!closed && !signal.aborted)
    const result = { op: 'git', sessionId, comparison: null }
    if (comparisons >= 3) return result
    comparisons++
    try {
      const cancel = AbortSignal.any([signal, lifetime.signal])
      result.comparison = await gitComparison(ctx, sessionId, req.path, cancel)
      allowed(!cancel.aborted)
      return result
    } finally { comparisons-- }
  }

  function request(req, signal) {
    if (req?.op === 'git') return git(req, signal)
    return transact(async () => {
      signal.throwIfAborted()
      if (req?.op === 'updates') {
        // Owner-only via Connection. Check only caller-supplied receipt pairs;
        // never enumerate grants or include quotes, bodies or session names.
        fields(req, ['op', 'checks', 'sessionId', 'reviewId'])
        check(req.sessionId === undefined && req.reviewId === undefined)
        check(Array.isArray(req.checks) && req.checks.length <= 128)
        const changed = []
        for (const item of req.checks) {
          fields(item, ['sessionId', 'reviewId', 'count'])
          const session = id(item.sessionId), review = id(item.reviewId)
          check(Number.isSafeInteger(item.count) && item.count >= 0)
          const key = digest(review), grant = grants.get(key)
          if (grant?.sessionId === session && grant.reviewId === review && active(grant) &&
              stateOf(key, grant).replies.length > item.count) changed.push(review)
        }
        return { op: 'updates', changed }
      }
      fields(req, ['sessionId', 'reviewId', 'op', ...(req?.op === 'submit' ? ['restricted', 'summary', 'items'] : [])])
      const { op, sessionId, reviewId } = req
      if (op === 'profile') return { op, scope: profiles.get('owner').scope }
      const receipt = { op, sessionId: id(sessionId), reviewId: id(reviewId) }
      const key = digest(reviewId)
      if (op === 'submit') {
        await submit(key, req, signal)
        return receipt
      }
      check(op === 'poll' || op === 'revoke')
      const grant = grants.get(key)
      // The owner may cancel a reservation before its grant reaches us. A
      // durable fence with no item IDs also rejects delayed or retried submits.
      if (op === 'revoke' && !grant) {
        await grants.put(key, { sessionId, reviewId, revoked: true, itemIds: [],
          createdAt: Date.now(), sessionCreatedAt: 0, restricted: false })
        return receipt
      }
      allowed(grant?.sessionId === sessionId && grant.reviewId === reviewId)
      if (op === 'revoke') {
        await revoke(key, grant)
        return receipt
      }
      allowed(active(grant))
      const state = stateOf(key, grant)
      return { ...receipt, replies: state.replies, progress: grant.review.items.map(item => progressOf(item, state)) }
    })
  }

  // Bound each model step, not just each individual nested PTC call. A UTF-8
  // byte is a conservative token allowance, not a claim to exact tokenization.
  function budget(agent, result) {
    const step = ctx.agents.turnBoundaryOf(agent.session).lastStepStartSeq
    const prior = budgets.get(agent)
    const spent = prior && prior.step === step ? prior.bytes : 0
    const bytes = spent + Buffer.byteLength(JSON.stringify(result)) + 128
    const meter = ctx.get('tokenMeter')
    const usage = meter?.contextPressure(agent.session)
    let available = 8192
    if (Number.isFinite(usage?.contextWindow) && Number.isFinite(usage.pressureTokens)) {
      const tokens = Math.max(usage.pressureTokens, meter.measure(agent.session).totalTokens)
      available = Math.min(32_768, usage.contextWindow - tokens - 4096)
    }
    check(bytes <= available, '本步读取余量不足，请先保留进度，待上下文有余量再继续。', 'budget')
    budgets.set(agent, { step, bytes })
  }

  async function execute(action, args, exec) {
    try {
      return await transact(async () => {
        const { agent, signal } = exec || {}
        allowed(agent && signal && !signal.aborted)
        allowed(exec.definition && exec.definition === byName.get('annotation_' + action))
        const match = forAgent(agent, g => action === 'list'
          ? g.reviewId === args.reviewId : g.itemIds.includes(args.itemId))
        allowed(match)
        const { key, grant } = match
        verifyTools(agent, grant.restricted)
        const state = stateOf(key, grant)
        const { result, update } = run(action, args, grant.review, state)
        if (action === 'list' || action === 'read') budget(agent, result)
        if (update) {
          await activity.put(key, update)
          // Do not return quoted text to a cancelled, retired or replaced Agent.
          allowed(!closed && active(grant) && !signal.aborted)
          const current = identity(agent, grant.restricted)
          verifyTools(agent, grant.restricted)
          allowed(current.sessionCreatedAt === grant.sessionCreatedAt && current.restricted === grant.restricted)
        }
        return result
      })
    } catch (error) {
      if (error instanceof ReviewError) throw error
      throw unavailable()
    }
  }

  return { initialize, close, request, registry }
}
