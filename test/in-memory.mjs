import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
// DSH_NOTE_BUNDLE is an optional trusted release directory. Never load a live
// profile's services or data. Only its installed executable files are imported.
const root = process.env.DSH_NOTE_BUNDLE
  ? pathToFileURL(process.env.DSH_NOTE_BUNDLE + '/') : new URL('../', import.meta.url)
export const releaseFile = file => new URL(file, root)
const { apply } = await import(releaseFile('index.js'))
const { createBridge } = await import(releaseFile('src/host/bridge.js'))

const signal = new AbortController().signal
const header = id => ({ id, createdAt: 100 })
const agent = id => ({ id, session: { id, header: header(id) }, ctx: {} })
const review = (reviewId = 'r', quote = '选中的引文', count = 1) => ({
  reviewId, summary: '逐条回答', items: Array.from({ length: count }, (_, i) => ({
    itemId: reviewId + i, quote, text: '怎么修改？', location: '第 1 行', label: '指南',
  })),
})
const media = () => ({ grants: {}, activity: {}, profiles: {} })

// The default fixture has no runtime dependency; optional integration below
// swaps in the shipped Connection, DomainFacility and ToolsService themselves.
async function fixture(t, disk = media(), native) {
  const live = new Map(['a', 'b'].map(id => [id, agent(id)]))
  const cold = new Map([['cold', header('cold')]])
  let source
  const cleanups = []
  const routes = new Map()
  let ctx = {
    effect(init) {
      const r = init()
      const dispose = typeof r === 'function' ? r : [...r][0]
      cleanups.push(dispose)
      return dispose
    },
    get(key) { return this[key] },
    provide(key, value) { this[key] = value },
    agents: { get: id => live.get(id), turnBoundaryOf: () => ({ lastStepStartSeq: 1 }) },
    agentPresets: {
      presetForSession: s => s.header.agentPreset,
      composedPreset: scope => scope.preset,
      inspectCompositions: scope => [{ id: scope.preset, leakedServices: [],
        modules: ['dsh-margin-notes/guard', '@deepseek-ai/dsh-persona'].map(moduleName => ({ moduleName })) }],
    },
    workspaceRegistry: { archivedSessionIds: [] },
    sessionPersistence: { stat: async id => ({ header: cold.get(id) }) },
    connection: { fetch: { register(route) { routes.set(route.path, route) } } },
    tools: {
      include(registry) { source = registry },
      guard(check) { this.checkGuards = check },
      get: (name, agent) => source.get(name, agent),
      getAll: agent => source.getAll(agent),
    },
    storageDomain: {
      async open(spec) {
        const tables = {}
        for (const [name, { valueSchema }] of Object.entries(spec.tables)) {
          const rows = new Map(Object.entries(disk[name]).map(([k, v]) => [k, valueSchema.parse(structuredClone(v))]))
          tables[name] = {
            entries: () => rows.entries(), get: key => rows.get(key),
            async put(key, value) {
              if (ctx.fault) throw new Error('private-path')
              disk[name][key] = structuredClone(value)
              rows.set(key, value)
            },
            async delete(key) { delete disk[name][key]; rows.delete(key) },
          }
        }
        return { table: name => tables[name], async close() {} }
      },
    },
  }
  const close = async () => { while (cleanups.length) await cleanups.pop()() }
  t.after(close)
  const client = { connection: { rpc: { async call(channel, endpoint, payload) {
    const route = routes.get(channel + '/' + endpoint)
    assert.deepEqual(route.methods, ['POST'])
    assert.equal(route.requestBody, 'buffered')
    const response = await route.fetch(new Request('https://example.invalid' + route.path, {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'client-request', rpcId: 'id', method: endpoint, payload }),
    }))
    assert.equal(response.status, 200)
    const envelope = await response.json()
    assert.equal(envelope.rpcId, 'id')
    return envelope.result
  } } } }
  if (native) ctx = await native(ctx, client, disk)
  await apply(ctx)
  const invoke = async (action, args, caller = live.get('a'), callSignal = signal) => {
    const name = 'annotation_' + action
    const definition = ctx.tools.get(name, caller)
    if (!definition) throw Error('Tool unavailable')
    const exec = { agent: caller, signal: callSignal, name, definition }
    const denied = ctx.tools.checkGuards(exec)
    if (denied) throw Error(denied.reason ?? denied)
    return definition.execute(args, exec)
  }
  return { ctx, client, close, live, disk, invoke, routes, ...createBridge(client) }
}

export { signal, agent, review, media, fixture, createBridge }

export async function nativeServices(setRoot) {
  const load = (name, entry = 'index') => import(pathToFileURL(process.env.DSH_NOTE_MODULES + '/dsh-' + name + '/lib/' + entry + '.js'))
  const { Context } = await import(pathToFileURL(process.env.DSH_NOTE_MODULES + '/cordis/lib/index.js'))
  const { NativeToolRegistry, ToolStep } = await load('tools', 'pipeline')
  const { HostConnectionService } = await load('client-connection')
  const { installConnection } = await load('client-connection', 'client.node')
  const { ToolsService, assertObjectJsonSchema, validateJsonSchemaValue } = await load('tools')
  const { DomainFacility } = await load('storage-domain')
  let peer
  const native = async (fixture, client, disk) => {
    const ctx = new Context()
    fixture.effect(() => () => ctx.fiber.dispose())
    for (const key of ['agents', 'agentPresets', 'workspaceRegistry', 'sessionPersistence']) ctx.provide(key, fixture[key])
    ctx.provide('systemPrompt', { tools() {} })
    ctx.provide('storage', { backend: { get: () => ({ kv: { open: async () => ({
      loadAll: async () => ({ tables: structuredClone(disk), global: null }),
      async putRecord(table, key, value) { disk[table][key] = structuredClone(value) },
      async deleteRecord(table, key) { delete disk[table][key] }, async close() {},
    }) } }) } })
    ctx.provide('storageDomain', new DomainFacility(ctx, { backend: 'memory' }))
    new ToolsService(ctx)
    if (setRoot) setRoot(ctx)
    else ctx.tools.setRoot(new NativeToolRegistry())
    new HostConnectionService(ctx, [])
    peer = ctx.connection.browserPeer
    const handler = ctx.connection.createSharedFetchHandler('/api')
    client.provide = fixture.provide
    installConnection(client, { transport: { fetch: (url, init) =>
      handler.fetch(new Request(new URL(url, 'https://example.invalid'), init), peer) } })
    return ctx
  }
  return { native, guest() { peer = { principal: { kind: 'guest' } } }, ToolStep, assertObjectJsonSchema, validateJsonSchemaValue }
}

export async function isolatedHost(t, disk = media()) {
  const native = process.env.DSH_NOTE_MODULES ? (await nativeServices()).native : undefined
  const h = await fixture(t, disk, native)
  let step = 0
  h.ctx.agents.turnBoundaryOf = () => ({ lastStepStartSeq: step })
  h.nextStep = () => { ++step }
  return h
}
