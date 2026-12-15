import { endpoint } from './bridge.js'
import { createStore } from './store.js'
import { domainSpec, ReviewError } from './records.js'

export const inject = ['tools', 'agents', 'agentPresets', 'connection', 'storageDomain',
  'sessionPersistence', 'workspaceRegistry']

// Connection.fetch exact routes are owner-only (including on worker carriers).
// Connection rejects non-owner peers before dispatch; its HTTP bridge also
// enforces Host, Origin, signed credentials and maxRequestBodyBytes. Reuse
// ClientConnectionRpc's correlated JSON envelope on that protected channel.
async function handle(request, store) {
  if (request.method !== 'POST' || request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return new Response(null, { status: 415 })
  }
  let client
  try {
    const bytes = await request.arrayBuffer()
    if (bytes.byteLength > 10 * 1024 * 1024) return new Response(null, { status: 413 })
    client = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes))
  } catch {
    return new Response(null, { status: 400 })
  }
  if (client?.type !== 'client-request' || client.method !== endpoint ||
      typeof client.rpcId !== 'string' || !client.rpcId || client.rpcId.length > 128) {
    return new Response(null, { status: 400 })
  }
  let result
  try {
    result = { ok: true, value: await store.request(client.payload, request.signal) }
  } catch (error) {
    // Do not expose storage paths, raw plugin errors, or the request in a reply.
    const { code, message } = error instanceof ReviewError ? error
      : new ReviewError('storage', '批注服务无法确认本次操作，请检查后核对评审状态。')
    result = { ok: false, error: { code, message, details: {} } }
  }
  return Response.json({ type: 'server-response', rpcId: client.rpcId, result },
    { headers: { 'cache-control': 'no-store' } })
}

export async function apply(ctx) {
  const domain = await ctx.storageDomain.open(domainSpec)
  const store = createStore(ctx, domain)
  ctx.effect(() => store.close)
  await store.initialize()
  ctx.tools.include(store.registry)
  // A nearer scope may shadow a PTC binding, which getAll() cannot inspect.
  // Never dispatch a granted annotation name to a different definition.
  ctx.tools.guard(({ agent, name, definition }) => {
    if (agent && definition && !store.registry.owns(definition) && store.registry.get(name, agent)) {
      return '批注工具已被替换，请重新确认评审。'
    }
  })
  ctx.provide('marginNotesHost', store.registry)
  ctx.connection.fetch.register({
    path: '/api/' + endpoint, methods: ['POST'], requestBody: 'buffered',
    fetch: request => handle(request, store),
  })
}
