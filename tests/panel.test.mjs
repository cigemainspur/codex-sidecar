import test from 'node:test'
import assert from 'node:assert/strict'
import {fixture,tmp,A,B} from './fixtures.mjs'
import {resolveEvent} from '../plugins/teamdesk-role/reader.mjs'
test('原生面板 · 多会话、改派、改规则、解绑与停用均不接管线程',async t=>{
 const {origin,dataDir,api,calls}=await fixture(t),cwd=tmp()
 let rev=(await api('open',cwd)).revision
 async function req(op,value={}){
  const res=await fetch(origin+'/panel',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({op,i:0,value,expectedRevision:rev})})
  let x=await res.json();assert(!x.error,x.error);rev=x.panel.revision;return x.panel
 }
 const get=id=>resolveEvent(dataDir+'/.teamdesk-native',{session_id:id,cwd,hook_event_name:'UserPromptSubmit'}).output?.hookSpecificOutput.additionalContext
 await req('assign',{id:A,cwd,roleId:'qa',confirm:true})
 await req('assign',{id:B,cwd,roleId:'qa',cursor:'next',confirm:true})
 await req('panelEnable',{confirm:true,enabled:true})
 await req('panelPrompt',{roleId:'qa',text:'QA_TEST_213'})
 assert.match(get(A),/QA_TEST_213/);assert.match(get(B),/QA_TEST_213/)
 await req('assign',{id:A,cwd,roleId:'dev',confirm:true})
 assert.match(get(A),/Codex Sidecar · dev/);assert.doesNotMatch(get(A),/QA_TEST_213/)
 await req('unassign',{id:A,confirm:true});assert.equal(get(A),undefined)
 await req('panelEnable',{confirm:true,enabled:false});assert.equal(get(B),undefined)
 assert(calls.every(m=>['initialize','initialized','thread/list'].includes(m)))
})
