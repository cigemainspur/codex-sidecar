import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import {once} from 'node:events'
import {execFileSync} from 'node:child_process'
import {fixture,tmp,A,B} from './fixtures.mjs'
import {nativePolicy} from '../src/compose.mjs'
import {resolveEvent} from '../plugins/teamdesk-role/reader.mjs'
import {normalize} from '../src/store.mjs'
import {legacy} from './fixtures.mjs'

async function setup(t){
 const ctx=await fixture(t),{api,dataDir}=ctx,cwd=tmp()
 await api('open',cwd)
 const market=execFileSync(process.execPath,['market.mjs',dataDir],{encoding:'utf8'}).trim()
 const dir=dataDir+'/.teamdesk-native',file=dir+'/snapshot.json'
 const event={hook_event_name:'UserPromptSubmit',cwd,session_id:A,prompt:'USER_PRIVATE_1234'}
 const hook=(e={})=>JSON.parse(execFileSync(process.execPath,[market+'/plugins/teamdesk-role/hook.mjs'],{
  input:JSON.stringify({...event,...e}),cwd,timeout:2000,encoding:'utf8'
 }))
 const assign=roleId=>api('assign',{cwd,id:A,confirm:true,roleId})
 const toggle=(scope,enabled)=>api('nativeSwitch',{scope,enabled,confirm:true})
 return {...ctx,assign,toggle,dir,file,hook,event}
}
test('编译隔离项目、角色、审批、单次、缺陷与权限',()=>{
 const db=normalize(legacy(tmp())).db,p=db.projects[0]
 p.issues.push({title:'PRIVATE'})
 for(const [j,status,scope,rule] of [[2,'生效','项目','APPROVED'],[2,'待确认','项目','PRIVATE'],[2,'生效','单次','PRIVATE'],[1,'生效','项目','DEV_ONLY']])
  p.lessons.push({j,status,scope,rule})
 const qa=nativePolicy(db,p,'qa')
 assert.doesNotMatch(qa.text,/DEV_ONLY/)
 assert.match(nativePolicy(db,p,'dev').text,/DEV_ONLY/)
 assert.match(qa.text,/APPROVED/)
 for(const id of ['lead','qa','dev'])assert.doesNotMatch(nativePolicy(db,p,id).text,/PRIVATE|本轮只读|允许本轮工作区写入|历史消息/)
 assert.doesNotMatch(nativePolicy(db,p,'dev').text,/APPROVED/)
 p.rules='大'.repeat(3000)
 assert(nativePolicy(db,p,'qa').reason)
})
test('A2 模拟宿主和 HTTP 模型端点，真实 Hook 子进程，无额外派发',async t=>{
 const {api,calls,hook,assign,toggle,event,file}=await setup(t)
 const observed=[]
 const model=http.createServer(async(req,res)=>{
  let data=''
  for await(const chunk of req)data+=chunk
  const {input}=JSON.parse(data)
  const dev=input.filter(x=>x.role==='developer').map(x=>x.content).join('')
  observed.push([dev.includes('QA_493'),dev.includes('DEV_854'),dev.includes(event.prompt)])
  res.end('{}')
 })
 model.listen(0,'127.0.0.1')
 await once(model,'listening')
 t.after(()=>model.close())
 async function submit(session_id=A){
  const text=hook({session_id}).hookSpecificOutput?.additionalContext
  const input=text?[{role:'developer',content:text}]:[]
  input.push({role:'user',content:event.prompt})
  await (await fetch('http://127.0.0.1:'+model.address().port+'/v1/responses',{method:'POST',body:JSON.stringify({input})})).text()
 }
 await api('prompt','QA_493')
 await api('prompt','DEV_854',1)
 await submit()
 await assign('qa')
 assert.deepEqual(hook(),{})
 await toggle('project',true)
 assert.deepEqual(hook(),{})
 await toggle('global',true)
 await submit()
 const state=await api('effectivePolicy',{id:A,roleId:'qa'})
 assert.equal(state.result.receipt.revision,state.revision)
 assert(!fs.readFileSync(file,'utf8').includes(event.prompt))
 await assign('dev')
 await submit()
 await submit(B)
 await api('unassign',{id:A,confirm:true})
 await submit()
 assert.deepEqual(observed,[[false,false,false],[true,false,false],[false,true,false],[false,false,false],[false,false,false]])
 assert(calls.every(x=>['initialize','initialized','thread/list'].includes(x)))
})
test('A7 异常跳过、撤销、权限、回执、100 次热解析',async t=>{
 const {api,assign,toggle,dir,file,hook,event}=await setup(t)
 await assign('qa')
 await toggle('project',true)
 await toggle('global',true)
 const s=JSON.parse(fs.readFileSync(file))
 assert.equal(fs.statSync(dir).mode&511,448)
 assert.equal(fs.statSync(file).mode&511,384)
 assert(hook().hookSpecificOutput)
 const times=[]
 for(let n=0;n<100;n++){
  const start=performance.now()
  assert(resolveEvent(dir,event).output)
  times.push(performance.now()-start)
 }
 const p95=times.sort((a,b)=>a-b)[94]
 t.diagnostic('100 次已预热进程内解析 P95 '+p95.toFixed(3)+' ms，失败 0')
 assert(p95<200)
 for(const e of [{cwd:tmp()},{session_id:'unknown'},{hook_event_name:'Stop'}])assert.deepEqual(hook(e),{})
 for(const patch of [{expires:Date.now()-1},{pid:2147483647},{host:'other-host'},{enabled:false}]){
  fs.writeFileSync(file,JSON.stringify({...s,...patch}))
  assert.deepEqual(hook(),{})
 }
 fs.writeFileSync(file,'broken')
 assert.deepEqual(hook(),{})
 fs.renameSync(file,file+'.old')
 fs.symlinkSync(file+'.old',file)
 assert.deepEqual(hook(),{})
 fs.unlinkSync(file)
 await toggle('project',false)
 assert.deepEqual(hook(),{})
 await toggle('global',false)
 assert.equal(fs.existsSync(file),false)
 assert((await api('effectivePolicy',{id:A,roleId:'qa'})).result.text)
})
test('真实服务关闭撤销，重启恢复，单写者及 Web/原生互斥',async t=>{
 const {api,assign,toggle,hook,file,dataDir,close}=await setup(t)
 await assign('qa')
 await toggle('project',true)
 await toggle('global',true)
 await assert.rejects(fixture(t,dataDir),/EEXIST/)
 await assert.rejects(api('bind',A))
 assert(hook().hookSpecificOutput)
 await close()
 assert(!fs.existsSync(file))
 assert.deepEqual(hook(),{})
 const restarted=await fixture(t,dataDir)
 assert(hook().hookSpecificOutput)
 await restarted.api('state')
 await restarted.api('unassign',{id:A,confirm:true})
 await restarted.api('bind',A)
 await assert.rejects(restarted.api('assign',{id:A,confirm:true,roleId:'qa',cwd:(await restarted.api('state')).projects[0].dir}))
 assert.deepEqual(hook(),{})
})
test('20 次模拟交替改派，逐轮读取当前版本，其他会话不注入',async t=>{
 const {api,assign,toggle,dir,event,calls}=await setup(t)
 await toggle('project',true)
 await toggle('global',true)
 for(let n=0;n<20;n++){
  const roleId=n%2?'qa':'dev'
  await assign(roleId)
  const state=await api('effectivePolicy',{id:A,roleId})
  assert.equal(resolveEvent(dir,event).output.hookSpecificOutput.additionalContext,state.result.text)
  assert.equal(resolveEvent(dir,{...event,session_id:B}).output,undefined)
 }
 assert.equal(calls.filter(x=>x==='thread/list').length,20)
 assert(calls.every(x=>['initialize','initialized','thread/list'].includes(x)))
})
