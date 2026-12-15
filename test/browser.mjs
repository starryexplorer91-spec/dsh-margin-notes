// Isolated smoke test of the distributed factory, not a second DSH server.
// A synthetic origin and service doubles keep real profiles, accounts and sessions out.
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'
import { mkdir, readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { agent, isolatedHost, releaseFile } from './in-memory.mjs'
const browser = await chromium.launch({executablePath:process.env.CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  headless:true, timeout:15000, args:['--disable-background-networking','--no-first-run']})
const errors = []
const cleanup = []
try {
  const host = await isolatedHost({after:fn => cleanup.push(fn)})
  const recipient = agent('A')
  host.live.set(recipient.id,recipient)
  const page = await browser.newPage({ viewport:{width:868,height:680}, reducedMotion:'reduce' })
  page.setDefaultTimeout(6000)
  // Both halves run their distributed code. Only the session/shell and model
  // are simulated. The test responder can only see a prompt and granted tools.
  await page.exposeFunction('reviewRpc',(route,name,payload)=>
    host.client.connection.rpc.call(route,name,payload,AbortSignal.timeout(5000)))
  const delivered=[]
  await page.exposeFunction('testRecipient',async text=>{
    host.nextStep()
    const reviewId=/^选区评审 ([a-f0-9-]+)/.exec(text)?.[1]
    assert.ok(reviewId && !delivered.includes(reviewId))
    delivered.push(reviewId)
    const run = (action,args)=>host.invoke(action,args,recipient)
    const {items}=await run('list',{reviewId})
    for(const {itemId} of items.reverse()) {
      const {content,partId}=await run('read',{itemId})
      assert.doesNotMatch(content,/这条不要发/)
      await run('reply',{itemId,body:'已核对：'+content,sources:[partId]})
    }
  })
  page.on('pageerror', e => errors.push(e.stack))
  page.on('console', m => { if(m.type()==='error')errors.push(m.text()) })
  await page.route('**/*', route => route.request().url()==='https://notes.invalid/' ? route.fulfill({
    status:200,contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><style>body{margin:0;font:15px system-ui;color-scheme:light dark;background:Canvas;color:CanvasText}main{width:460px;max-width:100vw;height:600px;margin:18px auto;border:1px solid #8884}#overlay{position:absolute;inset:0;pointer-events:none}#header{height:32px;text-align:right;margin-right:12px}</style><div id="header"></div><main></main><div id="overlay"></div>'
  }) : route.abort())
  const shell = (await build({stdin:{resolveDir:process.cwd(),contents:
    'import React from "react";import dom from "react-dom";window.platform={react:React,"react-dom":dom};window.__ModuleLoader__={load: row=>window.entry=row} '},
    write:false,bundle:true,define:{'process.env.NODE_ENV':'"production"'},format:'iife'})).outputFiles[0].text
  async function mount() {
    await page.goto('https://notes.invalid/')
    await page.addScriptTag({content:shell})
    await page.addScriptTag({path:fileURLToPath(releaseFile('client.js'))})
    await page.evaluate(() => {
      const {react:R,'react-dom':dom} = platform, slots={}, calls=window.calls=[]
      const plugin=entry.factory(name=>{ if(!platform[name]) throw Error(name); return platform[name] })
      const store=data=>({getSnapshot:()=>data,subscribe:()=>()=>{}})
      const state={sessionId:'A',openState:'open',subagent:null,removed:false,historyLoadStatus:'idle',blank:false}
      const binding={sessionId:'A',eventSource:store({entries:[],hasMore:false}),session:{...store(state),
        projections:{faceOf:key=>store(key==='agentPreset'?'standard':undefined)},
        beginSubmission:()=>({requestId:crypto.randomUUID(),abandon(){}}),
        prompt:async ([{text}],mode)=>{calls.push({text,mode});await window.testRecipient(text);return {ok:true,value:{accepted:true}}}}}
      const nodes=new Map(['西门已改为南门。','这条不要发。','星期六开放。'].map((text,seq)=>['m'+seq,{
        key:'m'+seq,target:'chat',visibility:'visible',kind:'user',data:{seq,messageId:'mid'+seq,
          source:{kind:'user'},content:[{type:'text',text}]}}]))
      // This suite exercises the Chinese UI explicitly, not the no-service fallback.
      const locale = { ...store({ active: 'zh' }),
        register(ns, dictionaries) { this.dictionary = dictionaries.zh; return () => {} },
        bind() { return (key, params) => this.dictionary[key].replace(/\{(\w+)\}/g, (token, name) => params?.[name] ?? token) },
      }
      const ctx={locale,effect:fn=>fn(),slots:{inject:(n,fn)=>fn(),register:({name,key},View)=>{slots[key||name]=View;return ()=>{}}},
        sidebarRight:{mounted:store('A'),active:()=>tab,commandTarget:()=>({tabId:tab.id,navigationRevision:tab.navigation.revision}),
          isTargetCurrent:target=>tab.navigation.revision===target.navigationRevision,
          openResource(address) {
            if(address!==tab.contentId) throw Error('different preview')
            tab.navigation={revision:tab.navigation.revision+1}
            window.render()
          }},
        documentPreviews:{register:()=>()=>{}},workspaces:{list:store({phase:'ready',state:'idle',archivedSessionIds:[],items:[{workspaceId:'W',sessionIds:['A']}]})},
        sessions:{list:store({phase:'ready',byId:{A:{id:'A',displayTitle:'活动策划'}},projectionsBySession:{},ids:['A']}),
          binding:()=>binding,subagentAddress:()=>undefined,retain:()=>({ready:Promise.resolve(binding),release(){}})},
        remoteAccess:{source:()=>store(true)},remote:{agentPresets:{list:async()=>({ok:false})},
          workspaceFiles:{stat:async()=>({ok:true,value:{absolutePath:'/test/来宾指南.md'}})}},
        uiConversation:{interactions:{register:()=>()=>{},getSnapshot:()=>['quote']},userText:{createEvaluator:()=>({text})=>[{id:'text',data:{text}}]},
          binding:()=>({target:()=>store({nodes,order:[...nodes.keys()]})})},
        connection:{rpc:{call:window.reviewRpc}}}
      const tab={id:'doc',visible:true,signal:new AbortController().signal,navigation:{revision:1},
        contentId:'dsh-resource://file/session/A//test/'+encodeURIComponent('来宾指南.md')}
      plugin.apply(ctx)
      const common={sessionId:'A',useSession:sel=>sel(state),scrollportRef:()=>{},resourceAddress:tab.contentId,useTabInfo:()=>({tab}),
        wrap:true,useResource:()=>({value:{absolutePath:'/test/来宾指南.md'}})}
      const root=dom.createRoot(document.querySelector('main'))
      window.unmountDocument=()=>root.render(null)
      window.render=(view='markdown',text='# 社区开放日 · 来宾指南\n\n欢迎来到社区！请从**西门**入场，沿主通道步行至接待区。\n\n## 当日安排\n\n- 09:30 签到\n- 10:00 参观展厅\n- 11:00 自由交流\n\n如需无障碍通道或其他帮助，请与工作人员联系。')=>root.render(R.createElement(slots['dsh-margin-notes/'+view],{...common,content:{kind:'text',text,eof:true}}))
      window.render()
      dom.createRoot(document.getElementById('header')).render(R.createElement(slots['conversation.session.header.utilities'],common))
      dom.createRoot(document.getElementById('overlay')).render(R.createElement(slots['shell.overlay'],{}))
    })
    await page.locator('.mn-doc-body').waitFor()
  }
  await mount()
  const click = name => page.getByRole('button',{name,exact:true}).click()
  const note = page.getByRole('textbox',{name:'批注内容'})
  const latencies=[]
  async function mark(selector) {
    const loc=page.locator(selector).first(), box=await loc.boundingBox()
    const y=box.y+box.height/2
    await page.mouse.move(box.x+1,y); await page.mouse.down(); await page.mouse.move(box.x+box.width-1,y,{steps:8})
    assert.equal(await page.locator('.mr-point').count(),0)
    await page.evaluate(()=>{ document.addEventListener('pointerup', () => window.started=performance.now(), {once:true,capture:true}); new MutationObserver((_,o)=>{
      if(document.querySelector('.mr-point')) {window.elapsed=performance.now()-window.started;o.disconnect()}
    }).observe(document.body,{childList:true,subtree:true}) })
    await page.mouse.up()
    await page.locator('.mr-point').waitFor()
    latencies.push(await page.evaluate(()=>window.elapsed))
    if (latencies.length===1) await page.screenshot({path:'.cache/select.png'})
    await page.locator('.mr-point').click()
    await note.waitFor()
  }
  await mkdir('.cache',{recursive:true})
  await mark('strong')
  await note.fill('西门是否已确认？')
  await page.screenshot({path:'.cache/compose.png'})
  await click('加入评审')
  await page.getByText('待提交 1',{exact:true}).waitFor()
  assert.equal(await page.evaluate(()=>calls.length),0)
  await mount()
  await page.getByText('待提交 1',{exact:true}).waitFor()
  await mark('.mn-doc-body h2')
  await note.fill('请说明具体时间。')
  await click('加入评审')
  await click('待提交 2')
  await page.getByRole('textbox',{name:'整体说明'}).fill('请逐条核对。')
  await page.screenshot({path:'.cache/batch.png'})
  await page.getByRole('button',{name:'编辑'}).first().click()
  await note.fill('西门是否最终确认？')
  await note.press('Control+Enter')
  await page.getByText('西门是否最终确认？',{exact:true}).waitFor()
  assert.equal(await page.evaluate(()=>calls.length),0)
  await click('提交评审（2）')
  const inbox = page.getByRole('button',{name:/^批注收件箱/})
  await page.getByRole('button',{name:'批注收件箱 · 2 条未读回复'}).waitFor()
  await inbox.click()
  await page.getByRole('button',{name:'未读 2',exact:true}).waitFor()
  assert.equal(await page.locator('.mr-inbox-row').count(),2)
  await page.evaluate(()=>window.unmountDocument())
  await page.locator('.mn-doc-body').waitFor({state:'hidden'})
  const row=page.locator('.mr-inbox-row').filter({hasText:'当日安排'})
  await row.locator('.mr-file-quote').click()
  await page.locator('.mn-doc-pin[data-state=active]').waitFor()
  await inbox.click()
  await page.getByRole('button',{name:'未读 2',exact:true}).waitFor()
  assert.equal(await row.locator('.mr-file-quote').evaluate(el=>el===document.activeElement),true)
  await row.locator('.mr-file-name').click()
  await page.locator('.mr-inbox-list').waitFor({state:'hidden'})
  await inbox.click()
  await page.getByRole('button',{name:'未读 2',exact:true}).waitFor()
  await page.locator('.mr-inbox-row .mr-resolve').first().click()
  await page.getByRole('button',{name:'未读 1',exact:true}).waitFor()
  await click('已解决 1');await click('重开')
  await page.getByRole('button',{name:'已解决 0',exact:true}).waitFor()
  await click('关闭')
  await page.locator('.mr-bar').getByRole('button',{name:/^讨论 2/}).click()
  await page.getByText('最近一轮 · 已回复 2/2',{exact:true}).waitFor()
  await page.locator('.mr-history').filter({hasText:'当日安排'}).locator('.mr-preview').click()
  await page.getByText('已核对：当日安排',{exact:true}).waitFor()
  await click('解决');await click('重开');await click('回复')
  await note.fill('能再解释一下吗？');await click('提交单条')
  await note.waitFor({state:'hidden'})
  assert.equal(await page.evaluate(()=>calls.length),2)
  await page.emulateMedia({colorScheme:'dark'})
  await page.setViewportSize({width:420,height:700})
  assert.equal(await page.locator('.mr-header button').count(),1)
  await inbox.click()
  await click('选消息')
  await page.getByRole('button',{name:'从这条开始'}).first().click()
  await page.getByRole('button',{name:'到这条结束'}).last().click()
  await page.getByRole('checkbox').nth(1).uncheck()
  await page.locator('dialog .mr-action').click()
  await note.fill('确认开放时间与地点。')
  await page.screenshot({path:'.cache/chat.png'})
  await click('提交单条');await note.waitFor({state:'hidden'})
  const prompts = await page.evaluate(()=>calls)
  assert.equal(prompts.length,3);assert.ok(prompts.every(p=>p.mode==='queue'))
  assert.doesNotMatch(prompts.at(-1).text,/这条不要发/)
  assert.match(prompts.at(-1).text,/星期六/)
  assert.match(prompts.at(-1).text,/南门/)
  await page.evaluate(()=>window.render('source','function openGate() {\n  return "西门";\n}'))
  await page.locator('.mn-doc-source').waitFor()
  await mark('[data-textpreview-line="2"]')
  await note.fill('是否有兜底返回值？')
  await page.keyboard.press('Escape')
  await page.getByText('草稿 1',{exact:true}).waitFor()
  await page.evaluate(()=>window.render())
  await page.locator('.mn-doc-markdown').waitFor()
  for(let i=0;i<17;i++) {
    await mark('.mn-doc-body h1')
    await page.keyboard.press('Escape');await note.waitFor({state:'hidden'})
  }
  const sorted = latencies.toSorted((a,b)=>a-b)
  console.log('20 pointer releases to button DOM p95:',sorted[18].toFixed(1),'ms')
  // Reverse-drag across a link and strong text without starting on a draggable
  // link. Check the native Selection and quoted text, not the user's clipboard.
  const sample = process.env.DSH_NOTE_SAMPLE
    ? await readFile(process.env.DSH_NOTE_SAMPLE,'utf8')
    : '原定从**西门**入场，现改为[南门](#arrival)。'
  await page.evaluate(markdown=>window.render('markdown',markdown),sample)
  const firstSentence = page.locator('.mn-doc-markdown p').filter({hasText:'原定从西门入场，现改为南门。'}).first()
  await firstSentence.waitFor()
  await firstSentence.scrollIntoViewIfNeeded()
  const {x,y,right,height}=await firstSentence.evaluate(p=>{
    const range = document.createRange()
    range.selectNodeContents(p)
    return range.getBoundingClientRect().toJSON()
  })
  await page.mouse.move(right-1,y+height/2);await page.mouse.down()
  await page.mouse.move(x+1,y+height/2,{steps:10})
  assert.equal(await page.locator('.mr-point').count(),0)
  await page.mouse.up()
  const action=page.locator('.mr-point')
  await action.waitFor()
  const expected='原定从西门入场，现改为南门。'
  assert.equal(await page.evaluate(()=>getSelection().toString()),expected)
  assert.equal(await action.evaluate(button=>{
    const b=button.getBoundingClientRect()
    return [...getSelection().getRangeAt(0).getClientRects()].some(r=>
      b.right>r.left && b.left<r.right && b.bottom>r.top && b.top<r.bottom)
  }),false,'button must not cover the selected glyphs')
  await page.screenshot({path:'.cache/reverse.png'})
  await action.click()
  await note.waitFor()
  assert.equal(await page.locator('.mr-quote .mr-prose').textContent(),expected)
  assert.ok(await note.evaluate(input=>document.activeElement===input))
  await page.keyboard.press('Escape');await note.waitFor({state:'hidden'})
  console.log('Reverse Markdown: exact native selection, unobstructed action, quote and focus OK')
  // DSH's actual native quote action is a different plugin. Test that a
  // coexisting quote surface keeps its own button + its DOM selection.
  await page.evaluate(()=>{
    const area=document.createElement('section')
    area.style='position:fixed;top:64px;left:15px;background:Canvas;padding:15px'
    area.dataset.conversationSession='A'
    area.innerHTML='<div data-chat-flow><div data-chat-node-key="m0" data-chat-flow-kind="user"><span data-text-interaction-source>西门已改为南门。</span></div><div data-text-interaction-surface aria-hidden="false"><div data-slot="conversation.chat.text-interaction"><button>引用</button></div></div></div>'
    document.body.append(area)
  })
  const menu = page.locator('[data-text-interaction-surface]')
  const box=await page.locator('[data-text-interaction-source]').boundingBox()
  await page.mouse.move(box.x+1,box.y+8);await page.mouse.down()
  await page.mouse.move(box.x+box.width-1,box.y+8,{steps:7});await page.mouse.up()
  await menu.getByRole('button',{name:'批注'}).waitFor()
  assert.equal(await menu.getByRole('button').count(),2)
  assert.equal(await page.evaluate(()=>getSelection().toString()),'西门已改为南门。')
  await menu.getByRole('button',{name:'批注'}).click()
  await note.fill('这段话可以直接引用吗？')
  await click('提交单条');await note.waitFor({state:'hidden'})
  assert.equal(await page.evaluate(()=>calls.length),4)
  assert.match(await page.evaluate(()=>calls.at(-1).text),/西门已改为南门/)
  assert.equal(await menu.getByRole('button',{name:'引用'}).count(),1)
  assert.equal(delivered.length,4)
  assert.equal(Object.keys(host.disk.grants).length,4)
  assert.equal(Object.values(host.disk.activity).flatMap(a=>a.replies).length,5)
  assert.deepEqual(errors,[])
  console.log('Chrome: factory loaded + real pointer selection, persistence, batch, reverse replies, resolve/reopen, follow-up and chat exclusion OK. Pointer-up to DOM (ms):',latencies)
} catch(e) {console.error(errors);throw e} finally {
  await browser.close()
  while(cleanup.length) await cleanup.pop()()
}
