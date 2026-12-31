import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {normalize,migrate,current} from '../src/store.mjs'
import {fixture,tmp,legacy,A,B} from './fixtures.mjs'

test('A8 数组与团队对象，备份、中断、幂等与恢复',()=>{
 const dir=tmp(),file=dir+'/projects.json',array=legacy(dir)
 const obj=normalize(array).db
 delete obj.schemaVersion
 delete obj.projects[0].bindings
 obj.team.common='用户模板'
 obj.projects[0].flags.qa=false
 obj.projects[0].lessons.push({j:2,rule:'测试',status:'生效',scope:'项目'})
 for(const raw of [array,obj]){
  const original=JSON.stringify(raw)
  fs.writeFileSync(file,original)
  assert.equal(migrate(dir).changed,false)
  assert.throws(()=>migrate(dir,true,()=>{throw Error('断电')}),/断电/)
  assert.equal(fs.readFileSync(file,'utf8'),original)
  const {backup}=migrate(dir,true)
  const after=fs.readFileSync(file,'utf8'),db=JSON.parse(after),p=db.projects[0]
  assert.equal(p.roles.length,5)
  assert.deepEqual(p.roles[2],{...array[0].roles[2],roleId:'qa'})
  assert.equal(current(p,A).enabled,false)
  assert.equal(fs.statSync(backup).mode&511,384)
  if(raw===obj){
   assert.equal(db.team.common,'用户模板')
   assert.equal(p.flags.qa,false)
   assert.equal(p.lessons[0].roleId,'qa')
  }
  assert.equal(migrate(dir,true).changed,false)
  assert.equal(fs.readFileSync(file,'utf8'),after)
  fs.copyFileSync(backup,file)
  assert.equal(fs.readFileSync(file,'utf8'),original)
 }
})
test('冲突、忙碌、释放中阻止迁移，旧库只读',async t=>{
 const dir=tmp(),file=dir+'/projects.json',raw=legacy(dir)
 raw[0].roles[1].id=A
 Object.assign(raw[0].roles[2],{busy:true,releasing:true,desktop:true})
 fs.writeFileSync(file,JSON.stringify(raw))
 assert.equal(migrate(dir,true).conflicts.length,2)
 const {api}=await fixture(t,dir)
 assert((await api('state')).readOnly)
 await assert.rejects(api('run','禁止执行'))
 assert.equal(fs.readFileSync(file,'utf8'),JSON.stringify(raw))
})
test('A1 同名隔离、工区确认、分页、原生多绑与改派只有只读协议',async t=>{
 const {api,calls}=await fixture(t),dirs=[tmp(),tmp(),tmp()].map(d=>d+'/same')
 dirs.forEach(d=>fs.mkdirSync(d))
 const [cwd,other,tree]=dirs
 await api('open',cwd)
 const d=await api('open',other)
 assert.notEqual(d.projects[0].projectId,d.projects[1].projectId)
 await assert.rejects(api('catalog',{cwd:other}))
 await assert.rejects(api('catalog',{cwd:tree}))
 await api('approveWorktree',{cwd:tree,confirm:true})
 const page=(await api('catalog',{cwd:tree})).result
 assert.deepEqual(page.data.map(x=>x.state),['空闲'])
 assert.equal((await api('catalog',{cwd:tree,cursor:page.nextCursor})).result.data[0].state,'未加载')
 const v={cwd,id:A,confirm:true,roleId:'qa'}
 await api('assign',v)
 const p=(await api('assign',{...v,id:B,cursor:'next'})).projects[0]
 assert.equal(p.bindings.filter(b=>b.roleId==='qa').length,2)
 await assert.rejects(api('assign',v,2,{expectedRevision:0}),/409/)
 await api('assign',{...v,roleId:'dev'})
 await api('preview','预览')
 await api('state')
 assert.equal((await api('unassign',v)).projects[0].bindings.filter(b=>b.endAt).length,2)
 assert(calls.every(x=>['initialize','initialized','thread/list'].includes(x)))
})
test('Web 运行、停止、交接、换绑保留日志',async t=>{
 const {api,calls}=await fixture(t)
 await api('open',tmp())
 await api('bind',A)
 const r=(await api('run','测试任务')).projects[0].roles[2]
 await api('stop',r.started)
 for(let n=0;n<30&&(await api('state')).projects[0].roles[2].busy;n++)await delay(10)
 await api('handoff',A)
 await assert.rejects(api('run','禁止派发'))
 await api('take',A)
 const p=(await api('bind',B)).projects[0]
 assert.match(p.history[0].log.join(''),/测试任务.*已停止/)
 for(const method of ['thread/resume','turn/start','turn/interrupt','thread/unsubscribe'])assert(calls.includes(method))
})
