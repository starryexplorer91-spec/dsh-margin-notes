import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
import { isolatedHost, review } from './in-memory.mjs'
import { makeSelection, chatSource, stillSelected, visibleRows } from '../src/chat/messages.js'
import { envelope, promptFor } from '../src/client/records.js'

test('QA-L1: 186 projected messages, two exclusions, one correction and no hidden neighbors', async t => {
  const entries = Array.from({length:186},(_,i)=> {
    const seq=i+1, key='row-'+seq
    const text=seq===93?'更正：北门关闭，改从南门入场。':seq===92||seq===94?'EXCLUDED-'+seq:'普通行 '+seq+' '+ 'x'.repeat(92)
    return [key,{target:'chat', kind:'user', visibility:'visible', key,
      data:{source:{kind:'user'},seq,messageId:'m'+seq,content:[
        {type:'text',text},{type:'text',hidden:true,text:'HIDDEN-CONTENT'},{type:'file',text:'FILE-CONTENT'}]}}]
  })
  const chat={nodes:new Map(entries),order:entries.map(([k])=>k)}
  const ctx={uiConversation:{userText:{createEvaluator:()=>({text})=>[{id:'text',data:{text}}]}}}
  const selection=makeSelection(visibleRows(ctx,chat),{from:1,to:186,excluded:new Set([92,94]),clips:new Map()})
  assert.equal(selection.messages.length,184)
  assert.ok(stillSelected(ctx,chat,selection))
  const batch=envelope(chatSource('origin'),[{selection,text:'请找出中段关于入口的更正。'}])
  const prompt=promptFor(batch,1024)
  assert.ok(prompt.length<=1024)
  assert.doesNotMatch(prompt,/普通行|南门|EXCLUDED|HIDDEN-CONTENT|FILE-CONTENT/)
  const h=await isolatedHost(t)
  await h.submit('a',batch)
  assert.doesNotMatch(JSON.stringify(h.disk),/EXCLUDED|HIDDEN-CONTENT|FILE-CONTENT/)
  const itemId=batch.items[0].itemId
  await assert.rejects(h.invoke('read',{itemId},h.live.get('b')))
  const hit=await h.invoke('read',{itemId,query:'更正：北门关闭'})
  assert.match(hit.content,/User · #93\s+更正：北门关闭，改从南门入场/)
  const excluded=await h.invoke('read',{itemId,query:'EXCLUDED'})
  assert.equal(excluded.found,false)
  let cursor, joined=''
  do {
    h.nextStep()
    const page=await h.invoke('read',{itemId,cursor})
    joined+=page.content
    cursor=page.nextCursor
  } while(cursor)
  assert.equal(joined,selection.text)
  assert.doesNotMatch(joined,/EXCLUDED|HIDDEN-CONTENT|FILE-CONTENT/)
  chat.nodes.get('row-93').data.content[0].text='新内容'
  assert.equal(stillSelected(ctx,chat,selection),false)
})

test('QA-L2: stop at 7/12, restore first unread part, deduplicate and revoke', async t => {
  const ledger = process.env.DSH_NOTE_LEDGER
  const content = ledger ? await readFile(ledger,'utf8')
    : Array.from({length:12},(_,i)=>('part-' + (i+1)).padEnd(1024,'.')).join('')
  const deltas = []
  const batch=review('twelve',content)
  const itemId=batch.items[0].itemId
  async function cover(host,start,end) {
    for(let i=start;i<end;i++) {
      host.nextStep()
      const part=await host.invoke('read',{itemId,cursor:String(i)})
      assert.equal(part.partNumber,i+1)
      assert.equal(part.content,content.slice(i*1024,(i+1)*1024))
      if (ledger) {
        assert.ok(part.content.startsWith('[P'+String(i+1).padStart(2,'0')+'/12]'))
        const rows=[...part.content.matchAll(/(P\d\d-\d\d) .+?计划 (\d+) .+?实收 (\d+)/g)]
        assert.equal(rows.length,15)
        for(const [,code,planned,actual] of rows) {
          if(planned!==actual) deltas.push([code,Number(actual)-Number(planned)])
        }
      }
      await host.invoke('checkpoint',{itemId,partId:part.partId,findings:'校验第 '+part.partNumber+' 段'})
    }
  }
  const h=await isolatedHost(t)
  await h.submit('a',batch)
  await cover(h,0,7)
  await h.close()
  const resumed=await isolatedHost(t,h.disk)
  const point=(await resumed.invoke('list',{reviewId:'twelve'})).items[0]
  assert.equal(point.totalParts,12)
  assert.equal(point.partsRead,7)
  assert.equal(point.checkpoints,7)
  assert.equal(point.firstPendingCursor,'7')
  assert.equal(point.replied,false)
  await cover(resumed,Number(point.firstPendingCursor),12)
  if (ledger) assert.deepEqual(deltas,[['P03-04',4],['P08-11',-7],['P12-02',3]])
  const answer={itemId,body:'核对完成',sources:[itemId+'#12']}
  await Promise.all([resumed.invoke('reply',answer),resumed.invoke('reply',answer)])
  const state=await resumed.poll('a','twelve')
  assert.equal(state.replies.length,1)
  assert.equal(state.progress[0].checkpoints,12)
  assert.equal(state.progress[0].firstPendingCursor,null)
  await resumed.revoke('a','twelve')
  await assert.rejects(resumed.invoke('read',{itemId}))
  await assert.rejects(resumed.invoke('reply',answer))
})
