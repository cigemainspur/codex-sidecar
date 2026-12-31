import {test} from 'node:test'
import assert from 'node:assert/strict'
import {desktop,ensureProject,listRoots,livePage} from '../src/desktop.mjs'
import {spawn} from 'node:child_process'
import fs from 'node:fs'
import {setTimeout as wait} from 'node:timers/promises'

test('已有项目复用，移除和归档后列表同步，过滤已移入其他项目的对话',async()=>{
 let roots=[{name:'项目',id:'p',roots:[{path:'/one'}]}],threads=[{id:'a'},{id:'b',projectId:'other'}]
 const call=async(method,params)=>{
  if(method==='project/list')return {data:roots}
  assert.equal(method,'thread/list')
  assert(params.currentAccountOnly && params.useStateDbOnly)
  return {data:threads.filter(t=>!!t.archived===params.archived)}
 }
 assert.equal((await ensureProject(call,'/one','项目')).id,'p')
 const list=async archived=>(await livePage(call,'/one',{cwd:'/one',archived})).data.map(t=>t.id)
 assert.deepEqual(await list(false),['a'])
 threads[0].archived=true
 assert.deepEqual(await list(false),[])
 assert.deepEqual(await list(true),['a'])
 threads=[]
 assert.deepEqual(await list(true),[])
 roots=[]
 await assert.rejects(list(false),/移除/)
})
test('真实 Codex 隔离目录：添加、复用、移除、重新添加',{skip:!process.env.TEAMDESK_REAL_TEST},async t=>{
 const home=fs.mkdtempSync('/private/tmp/teamdesk-sync-')
 const dir=home+'/新建 项目'
 fs.mkdirSync(dir)
 fs.mkdirSync(home+'/app-server-control')
 const socket=home+'/app-server-control/app-server-control.sock'
 const app=spawn('codex',['app-server','--listen','unix://'+socket],{cwd:home,env:{HOME:home,CODEX_HOME:home,PATH:process.env.PATH},stdio:'ignore'})
 t.after(()=>app.kill())
 for(let i=0;i<80&&!fs.existsSync(socket);i++)await wait(50)
 assert(fs.existsSync(socket))
 const add=()=>desktop(call=>ensureProject(call,dir,'新建 项目'),home)
 const p=await add()
 assert.deepEqual(await add(),p)
 assert.deepEqual(await desktop(listRoots,home),[p])
 await desktop(call=>call('project/delete',{projectId:p.id}),home)
 assert.deepEqual(await desktop(listRoots,home),[])
 assert.notEqual((await add()).id,p.id)
})
