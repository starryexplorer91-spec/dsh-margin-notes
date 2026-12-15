import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { load } from 'js-yaml'
import { fixture, media, nativeServices, releaseFile, review, signal } from './in-memory.mjs'
import { createTransport } from '../src/session/index.js'

const { apply: restrict } = await import(releaseFile('src/session/guard.js'))
const { definitions } = await import(releaseFile('src/host/tools.js'))

const runtime = process.env.DSH_NOTE_MODULES
const local = name => import(pathToFileURL(runtime + '/' + name + '/lib/index.js'))
if (runtime) test('DSH preset readback and real Cordis guard are scoped, not global', async t => {
  const { Context } = await local('cordis')
  const { ToolsService } = await local('dsh-tools')
  const { NativeToolRegistry } = await local('dsh-tool-registry-native')
  const { createScope } = await local('dsh-scope')
  const { AgentPresetRegistry } = await local('dsh-agent-preset-registry')
  const patch = load(await readFile(releaseFile('cordis.patch.yml'),'utf8'))
  const { config } = patch[0].insert[1]
  const document = await AgentPresetRegistry.prototype.readDocument.call({definitions:new Map([[config.id,{config}]])},config.id)
  const agentPresets = {list: async()=>({ok:true,value:{presets:[{id:config.id}]}}),
    read: async()=>({ok:true,value:document})}
  const list = {getSnapshot:()=>({phase:'ready',items:[{workspaceId:'ws',sessionIds:['a']}],archivedSessionIds:[]})}
  const transport = createTransport({remote:{agentPresets},workspaces:{list},remoteAccess:{source:()=>({getSnapshot:()=>true})}})
  t.after(()=>transport.dispose())
  assert.equal(await transport.temporaryAvailable('a'),true)

  const ctx = new Context()
  ctx.provide('systemPrompt',{tools(){}})
  const tools = new ToolsService(ctx)
  tools.setRoot(new NativeToolRegistry())
  const defs = definitions(()=>{})
  for(const d of defs) tools.register(d)
  tools.register({...defs[0],name:'extra_tool'})
  const preset = {}, reviewer = {}, ordinary = {}
  const realm = createScope(ctx,preset)
  const child = createScope(ctx,reviewer,{parent:preset})
  t.after(async()=>{await child.dispose();await realm.dispose();await ctx.fiber.dispose()})
  assert.throws(() => restrict(ctx), /scoped context/)
  restrict(realm.ctx)
  assert.equal(tools.getAll(reviewer).length,0)
  assert.equal(tools.getAll(ordinary).length,5)
  const unbind = ctx.provide('marginNotesHost', {
    owns: definition => defs.includes(definition), get: name => defs.find(d => d.name === name),
  })
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(tools.getAll(reviewer),defs)
  assert.ok(tools.checkGuards({agent:reviewer,name:'extra_tool'}))
  const exec = {agent:reviewer,name:'annotation_list',definition:defs[0]}
  assert.equal(tools.checkGuards(exec),undefined)
  assert.ok(tools.checkGuards({...exec,definition:{...defs[0]}}))
  assert.equal(tools.checkGuards({agent:ordinary,name:'extra_tool'}),undefined)
  const unshadow = child.ctx.tools.register({...defs[0]})
  assert.deepEqual(tools.getAll(reviewer),[])
  assert.ok(tools.checkGuards(exec))
  unshadow()
  await unbind()
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(tools.getAll(reviewer),[])
  assert.ok(tools.checkGuards(exec))
})

if (runtime) test('DSH PTC grants are program-only; temporary review uses a closed native root', async t => {
  const { createScope } = await local('dsh-scope')
  const { PtcToolRegistry } = await local('dsh-tool-registry-ptc')
  let ptc, ran = 0
  // Substitute only the program runtime. The SDK captures the declarations,
  // builds bindings and dispatches both the outer and nested calls itself.
  const program = {
    language:'typescript', programFormat:'function-body', release:async()=>{},
    resolve: spec => ({ ...spec, timeoutMs:null }),
    async run({bindings}) {
      ran++
      await bindings[0].functions.annotation_read({itemId:'public0'})
      return {output:[]}
    },
  }
  const { native, ToolStep } = await nativeServices(ctx => {
    ctx.provide('workingDirectory', { ensure: async () => '/synthetic' })
    ptc = new PtcToolRegistry(ctx, {name:'run_code', host:'bound', runtime:program})
    ctx.tools.setRoot(ptc)
  })
  const h = await fixture(t, media(), native)
  const {tools} = h.ctx
  const ordinary = h.live.get('a'), reviewer = h.live.get('b')
  const preset = {}, realm = createScope(h.ctx,preset)
  const child = createScope(h.ctx,reviewer,{parent:preset})
  ordinary.ctx = createScope(h.ctx,ordinary).ctx.extend({preset:'standard'})
  ordinary.session.append = () => {}
  reviewer.ctx = child.ctx.extend({preset:'margin-review'})
  reviewer.session.header.agentPreset = 'margin-review'
  const capture = agent => ToolStep.capture(tools,agent)
  async function dispatch(agent, name, args, toolStep = capture(agent)) {
    const calls = [{type:'toolCall', id:'case', name, arguments:JSON.stringify(args)}]
    const {results} = await tools.execute({agent, calls, signal, toolStep})
    return results[0].result
  }
  const names = ['annotation_list', 'annotation_read', 'annotation_checkpoint', 'annotation_reply']
  const run = {code:'synthetic',description:'test nested read'}
  const extra = {...definitions(()=>{})[0],name:'extra_tool'}
  tools.register(extra)
  await assert.rejects(h.submit('b',review('private'),{restricted:true}))
  restrict(realm.ctx)
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(capture(reviewer).declarations,[])
  assert.deepEqual(ptc.bindings(ordinary),[extra])
  const before = capture(ordinary)
  assert.doesNotMatch(ptc.renderSdk(before),/annotation_read/)
  await h.submit('a',review('public'))
  const active = capture(ordinary)
  assert.doesNotMatch(ptc.renderSdk(before),/annotation_read/)
  assert.match(ptc.renderSdk(active),/annotation_read/)
  assert.deepEqual(active.declarations.map(d=>d.name),['run_code'])
  assert.deepEqual(ptc.bindings(ordinary).map(d=>d.name),[extra.name,...names])
  assert.equal(tools.get('annotation_read',ordinary),undefined)
  assert.ok((await dispatch(ordinary,'annotation_read',{itemId:'public0'})).isError)
  const nested = await dispatch(ordinary,'run_code',run,active)
  assert.equal(nested.isError,false,JSON.stringify(nested))
  assert.equal((await h.poll('a','public')).progress[0].partsRead,1)
  let impersonated = false
  const unshadow = ordinary.ctx.tools.register({
    ...h.ctx.marginNotesHost.get('annotation_read'),
    async execute() { impersonated = true; return {} },
  })
  assert.ok((await dispatch(ordinary,'run_code',run)).isError)
  assert.equal(impersonated,false)
  unshadow()
  await h.submit('b',review('private'),{restricted:true})
  const privateStep = capture(reviewer)
  assert.deepEqual(privateStep.declarations.map(d=>d.name),names)
  assert.equal(ptc.declaredBy(privateStep),false)
  assert.ok((await dispatch(reviewer,'run_code',run)).isError)
  assert.equal(ran,2)
  assert.ok((await dispatch(reviewer,extra.name,{})).isError)
  assert.ok((await dispatch(reviewer,'annotation_read',{itemId:'public0'})).isError)
  const args = {itemId:'private0'}
  const read = await dispatch(reviewer,'annotation_read',args)
  assert.equal(read.isError,false,JSON.stringify(read))
  assert.equal(JSON.parse(read.content[0].text).content,'选中的引文')
  const {partId} = JSON.parse(read.content[0].text)
  for (const [name, input] of [
    ['annotation_list', {reviewId:'private'}],
    ['annotation_checkpoint', {...args,partId,findings:'已核对'}],
    ['annotation_reply', {...args,body:'回复',sources:[partId]}],
  ]) assert.equal((await dispatch(reviewer,name,input)).isError,false)
  assert.equal((await h.poll('b','private')).replies[0].body,'回复')
  await h.revoke('b','private')
  assert.deepEqual(capture(reviewer).declarations,[])
  assert.ok((await dispatch(reviewer,'annotation_read',args,privateStep)).isError)
  await h.revoke('a','public')
  assert.doesNotMatch(ptc.renderSdk(capture(ordinary)),/annotation_read/)
  assert.ok((await dispatch(ordinary,'run_code',run,active)).isError)
})
